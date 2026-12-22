use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter, Manager};

pub const BUILTIN_PROCTORED_KEYWORDS: &[&str] = &[
    "codetantra",
    "safeexambrowser",
    "respondus",
    "lockdownbrowser",
    "mercer",
    "mettl",
    "examplify",
    "pearsonvue",
    "honorlock",
    "examity",
    "proctoru",
    "proctorio",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuietAppsConfig {
    pub auto_pause_proctored: bool,
    pub auto_pause_fullscreen: bool,
    pub excluded_apps: Vec<String>,
}

impl Default for QuietAppsConfig {
    fn default() -> Self {
        Self {
            auto_pause_proctored: true,
            auto_pause_fullscreen: false,
            excluded_apps: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct AutoPauseStatus {
    pub paused: bool,
    pub reason: Option<String>,
}

static CONFIG_CACHE: OnceLock<Mutex<QuietAppsConfig>> = OnceLock::new();
static STATUS_CACHE: OnceLock<Mutex<AutoPauseStatus>> = OnceLock::new();
static APP_AUTO_PAUSED: AtomicBool = AtomicBool::new(false);

fn config_file_path() -> Option<PathBuf> {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var_os("HOME").map(|h| {
                #[cfg(target_os = "macos")]
                {
                    PathBuf::from(h).join("Library").join("Application Support")
                }
                #[cfg(not(target_os = "macos"))]
                {
                    PathBuf::from(h).join(".config")
                }
            })
        })?;
    Some(base.join("VoiceFlow").join("quiet_apps.json"))
}

fn load_config_from_disk() -> QuietAppsConfig {
    if let Some(path) = config_file_path() {
        if let Ok(raw) = fs::read_to_string(path) {
            if let Ok(parsed) = serde_json::from_str::<QuietAppsConfig>(&raw) {
                return parsed;
            }
        }
    }
    QuietAppsConfig::default()
}

fn config_lock() -> &'static Mutex<QuietAppsConfig> {
    CONFIG_CACHE.get_or_init(|| Mutex::new(load_config_from_disk()))
}

fn status_lock() -> &'static Mutex<AutoPauseStatus> {
    STATUS_CACHE.get_or_init(|| Mutex::new(AutoPauseStatus::default()))
}

pub fn get_config() -> QuietAppsConfig {
    config_lock()
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

pub fn save_config(config: QuietAppsConfig) -> Result<QuietAppsConfig, String> {
    let cleaned = QuietAppsConfig {
        auto_pause_proctored: config.auto_pause_proctored,
        auto_pause_fullscreen: config.auto_pause_fullscreen,
        excluded_apps: config
            .excluded_apps
            .into_iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect(),
    };

    if let Some(path) = config_file_path() {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let json = serde_json::to_string_pretty(&cleaned).map_err(|e| e.to_string())?;
        fs::write(path, json).map_err(|e| e.to_string())?;
    }

    if let Ok(mut guard) = config_lock().lock() {
        *guard = cleaned.clone();
    }

    Ok(cleaned)
}

pub fn is_auto_paused() -> bool {
    APP_AUTO_PAUSED.load(Ordering::SeqCst)
}

pub fn get_status() -> AutoPauseStatus {
    status_lock()
        .lock()
        .map(|g| g.clone())
        .unwrap_or_default()
}

fn format_reason(keyword: &str, app_name: &str, exe_name: &str) -> String {
    if app_name != "Application" && !app_name.is_empty() {
        return app_name.to_string();
    }
    if !exe_name.is_empty() {
        return exe_name.trim_end_matches(".exe").to_string();
    }
    keyword.to_string()
}

pub fn check_context_match(ctx: &crate::context::AppContext, cfg: &QuietAppsConfig) -> Option<String> {
    let exe_lower = ctx.exe_name.to_lowercase();
    let title_lower = ctx.window_title.to_lowercase();

    if cfg.auto_pause_proctored {
        for kw in BUILTIN_PROCTORED_KEYWORDS {
            if exe_lower.contains(kw) || title_lower.contains(kw) {
                let label = if *kw == "codetantra" {
                    "CodeTantra".to_string()
                } else {
                    format_reason(kw, &ctx.app_name, &ctx.exe_name)
                };
                return Some(label);
            }
        }
    }

    for pattern in &cfg.excluded_apps {
        let p = pattern.trim().to_lowercase();
        if p.is_empty() {
            continue;
        }
        let normalized = p.trim_end_matches(".exe");
        if exe_lower.contains(normalized) || title_lower.contains(normalized) {
            return Some(format_reason(pattern, &ctx.app_name, &ctx.exe_name));
        }
    }

    if cfg.auto_pause_fullscreen && ctx.is_fullscreen {
        let label = if ctx.app_name != "Application" {
            format!("Fullscreen ({})", ctx.app_name)
        } else {
            "Fullscreen app".to_string()
        };
        return Some(label);
    }

    None
}

pub fn evaluate_foreground_hwnd(app: &AppHandle, hwnd: isize) -> AutoPauseStatus {
    if crate::is_voiceflow_hwnd(app, hwnd) {
        return apply_status(app, AutoPauseStatus::default());
    }

    let ctx = crate::context::get_window_context(hwnd);
    let cfg = get_config();
    let matched_reason = check_context_match(&ctx, &cfg);

    let next_status = match matched_reason {
        Some(reason) => AutoPauseStatus {
            paused: true,
            reason: Some(reason),
        },
        None => AutoPauseStatus::default(),
    };

    apply_status(app, next_status)
}

fn apply_status(app: &AppHandle, next_status: AutoPauseStatus) -> AutoPauseStatus {
    let changed = {
        let mut guard = match status_lock().lock() {
            Ok(g) => g,
            Err(_) => return next_status,
        };
        if *guard == next_status {
            false
        } else {
            *guard = next_status.clone();
            true
        }
    };

    APP_AUTO_PAUSED.store(next_status.paused, Ordering::SeqCst);

    if changed {
        if next_status.paused {
            println!(
                "[QuietApps] Auto-paused VoiceFlow ({})",
                next_status.reason.as_deref().unwrap_or("quiet app")
            );
            let state = app.state::<crate::window::AppState>();
            if let Ok(service) = state.wake_word_service.lock() {
                service.pause_for_os_lock();
            }
            #[cfg(target_os = "windows")]
            crate::keyboard_hook::set_hook_active(false);
            crate::media_ducking::restore_sessions();
            if let Some(overlay) = app.get_webview_window("overlay") {
                if crate::is_overlay_window_visible(&overlay) {
                    crate::hide_overlay_window(&overlay);
                    let _ = overlay.emit("overlay:hide", ());
                }
            }
        } else {
            println!("[QuietApps] Resumed VoiceFlow");
            let state = app.state::<crate::window::AppState>();
            if let Ok(service) = state.wake_word_service.lock() {
                service.resume_from_os_lock();
            }
        }

        crate::tray::update_tray_auto_pause(next_status.reason.as_deref());
        let _ = app.emit("app:auto-pause-changed", &next_status);
    }

    next_status
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::context::AppContext;

    #[test]
    fn auto_pauses_on_codetantra_exe_or_title() {
        let cfg = QuietAppsConfig::default();

        let by_exe = AppContext {
            app_name: "CodeTantra".into(),
            exe_name: "codetantra.exe".into(),
            window_title: "Workspace".into(),
            category: "default".into(),
            is_fullscreen: false,
        };
        assert_eq!(check_context_match(&by_exe, &cfg), Some("CodeTantra".into()));

        let by_title = AppContext {
            app_name: "Chrome".into(),
            exe_name: "chrome.exe".into(),
            window_title: "CodeTantra Assessment - Google Chrome".into(),
            category: "browser".into(),
            is_fullscreen: false,
        };
        assert_eq!(check_context_match(&by_title, &cfg), Some("CodeTantra".into()));
    }

    #[test]
    fn auto_pauses_on_custom_excluded_app_and_fullscreen() {
        let cfg = QuietAppsConfig {
            auto_pause_proctored: false,
            auto_pause_fullscreen: true,
            excluded_apps: vec!["excel.exe".into()],
        };

        let excel = AppContext {
            app_name: "Microsoft Excel".into(),
            exe_name: "excel.exe".into(),
            window_title: "Budget.xlsx".into(),
            category: "default".into(),
            is_fullscreen: false,
        };
        assert_eq!(check_context_match(&excel, &cfg), Some("Microsoft Excel".into()));

        let fullscreen_ppt = AppContext {
            app_name: "PowerPoint".into(),
            exe_name: "powerpnt.exe".into(),
            window_title: "Slide Show".into(),
            category: "default".into(),
            is_fullscreen: true,
        };
        assert_eq!(
            check_context_match(&fullscreen_ppt, &cfg),
            Some("Fullscreen (PowerPoint)".into())
        );
    }
}
