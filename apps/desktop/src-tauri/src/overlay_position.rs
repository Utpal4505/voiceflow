use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, PhysicalPosition, Position};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayConfig {
    pub position: String, // "top-center" | "center" | "bottom-center"
}

impl Default for OverlayConfig {
    fn default() -> Self {
        Self {
            position: "bottom-center".to_string(),
        }
    }
}

static CONFIG_CACHE: OnceLock<Mutex<OverlayConfig>> = OnceLock::new();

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
    Some(base.join("VoiceFlow").join("overlay_config.json"))
}

fn load_config_from_disk() -> OverlayConfig {
    if let Some(path) = config_file_path() {
        if let Ok(raw) = fs::read_to_string(path) {
            if let Ok(parsed) = serde_json::from_str::<OverlayConfig>(&raw) {
                return parsed;
            }
        }
    }
    OverlayConfig::default()
}

fn config_lock() -> &'static Mutex<OverlayConfig> {
    CONFIG_CACHE.get_or_init(|| Mutex::new(load_config_from_disk()))
}

pub fn normalize_position(pos: &str) -> &'static str {
    match pos.trim().to_lowercase().as_str() {
        "top-center" => "top-center",
        "center" => "center",
        _ => "bottom-center",
    }
}

pub fn get_position() -> String {
    config_lock()
        .lock()
        .map(|g| normalize_position(&g.position).to_string())
        .unwrap_or_else(|_| "bottom-center".to_string())
}

pub fn set_position(position: &str) -> Result<String, String> {
    let normalized = normalize_position(position).to_string();
    let cfg = OverlayConfig {
        position: normalized.clone(),
    };

    if let Some(path) = config_file_path() {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let json = serde_json::to_string_pretty(&cfg).map_err(|e| e.to_string())?;
        fs::write(path, json).map_err(|e| e.to_string())?;
    }

    if let Ok(mut guard) = config_lock().lock() {
        *guard = cfg;
    }

    Ok(normalized)
}

pub fn calculate_overlay_coords(
    work_x: i32,
    work_y: i32,
    work_w: i32,
    work_h: i32,
    overlay_w: i32,
    overlay_h: i32,
    scale_factor: f64,
    position: &str,
) -> (i32, i32) {
    let x = work_x + ((work_w - overlay_w) / 2).max(0);
    let y = match normalize_position(position) {
        "top-center" => {
            let margin = (16.0 * scale_factor).round() as i32;
            work_y + margin
        }
        "center" => work_y + ((work_h - overlay_h) / 2).max(0),
        _ => {
            // "bottom-center"
            let margin = (14.0 * scale_factor).round() as i32;
            work_y + (work_h - overlay_h - margin).max(0)
        }
    };
    (x, y)
}

#[cfg(target_os = "windows")]
fn get_target_work_area(
    overlay: &tauri::WebviewWindow,
    target_hwnd: Option<isize>,
) -> Option<(i32, i32, i32, i32, f64)> {
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };

    if let Some(hwnd_val) = target_hwnd {
        if hwnd_val != 0 {
            unsafe {
                let monitor = MonitorFromWindow(hwnd_val as HWND, MONITOR_DEFAULTTONEAREST);
                if !monitor.is_null() {
                    let mut mi = std::mem::zeroed::<MONITORINFO>();
                    mi.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
                    if GetMonitorInfoW(monitor, &mut mi) != 0 {
                        let work = mi.rcWork;
                        let scale = overlay.scale_factor().unwrap_or(1.0);
                        return Some((
                            work.left,
                            work.top,
                            work.right - work.left,
                            work.bottom - work.top,
                            scale,
                        ));
                    }
                }
            }
        }
    }

    get_tauri_monitor_work_area(overlay)
}

#[cfg(not(target_os = "windows"))]
fn get_target_work_area(
    overlay: &tauri::WebviewWindow,
    _target_hwnd: Option<isize>,
) -> Option<(i32, i32, i32, i32, f64)> {
    get_tauri_monitor_work_area(overlay)
}

fn get_tauri_monitor_work_area(overlay: &tauri::WebviewWindow) -> Option<(i32, i32, i32, i32, f64)> {
    let monitor = overlay
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| overlay.primary_monitor().ok().flatten())?;
    let work = monitor.work_area();
    Some((
        work.position.x,
        work.position.y,
        work.size.width as i32,
        work.size.height as i32,
        monitor.scale_factor(),
    ))
}

pub fn position_overlay_window(
    _app: &AppHandle,
    overlay: &tauri::WebviewWindow,
    target_hwnd: Option<isize>,
    override_pos: Option<&str>,
) {
    let Some((work_x, work_y, work_w, work_h, scale)) = get_target_work_area(overlay, target_hwnd)
    else {
        let _ = overlay.center();
        return;
    };

    let size = overlay
        .outer_size()
        .map(|s| (s.width as i32, s.height as i32))
        .unwrap_or(((480.0 * scale) as i32, (100.0 * scale) as i32));

    let pos_owned;
    let pos_str = match override_pos {
        Some(p) => p,
        None => {
            pos_owned = get_position();
            &pos_owned
        }
    };

    let (x, y) = calculate_overlay_coords(
        work_x, work_y, work_w, work_h, size.0, size.1, scale, pos_str,
    );

    let _ = overlay.set_position(Position::Physical(PhysicalPosition::new(x, y)));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_positions_for_standard_and_scaled_work_areas() {
        // 1920x1040 work area (40px taskbar at bottom), 480x100 overlay, 1.0 scale
        assert_eq!(
            calculate_overlay_coords(0, 0, 1920, 1040, 480, 100, 1.0, "top-center"),
            (720, 16)
        );
        assert_eq!(
            calculate_overlay_coords(0, 0, 1920, 1040, 480, 100, 1.0, "center"),
            (720, 470)
        );
        assert_eq!(
            calculate_overlay_coords(0, 0, 1920, 1040, 480, 100, 1.0, "bottom-center"),
            (720, 926)
        );

        // Secondary monitor offset at (1920, 0) with 1.5x DPI scale
        assert_eq!(
            calculate_overlay_coords(1920, 0, 2560, 1380, 720, 150, 1.5, "bottom-center"),
            (2840, 1209)
        );
    }
}
