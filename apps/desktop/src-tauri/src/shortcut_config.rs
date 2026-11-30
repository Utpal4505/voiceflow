use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::str::FromStr;
use tauri_plugin_global_shortcut::Shortcut;

#[derive(Debug, Clone)]
pub struct ShortcutSpec {
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
    pub super_key: bool,
    pub vk: u16,
    pub key_token: String,
    pub canonical: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct ShortcutFile {
    shortcut: String,
}

pub fn default_shortcut_str() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "Alt+Space"
    }
    #[cfg(not(target_os = "macos"))]
    {
        "Control+Space"
    }
}

fn config_file_path() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    let base = std::env::var_os("APPDATA").map(PathBuf::from);
    #[cfg(target_os = "macos")]
    let base = std::env::var_os("HOME")
        .map(|h| PathBuf::from(h).join("Library").join("Application Support"));
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let base = std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config"));

    base.map(|b| b.join("VoiceFlow").join("shortcut.json"))
}

pub fn load_saved_shortcut() -> String {
    if let Some(path) = config_file_path() {
        if let Ok(raw) = fs::read_to_string(&path) {
            if let Ok(parsed) = serde_json::from_str::<ShortcutFile>(&raw) {
                if let Ok(spec) = parse_shortcut(&parsed.shortcut) {
                    return spec.canonical;
                }
            }
        }
    }
    default_shortcut_str().to_string()
}

pub fn save_shortcut(canonical: &str) -> Result<(), String> {
    let path = config_file_path().ok_or_else(|| "Unable to resolve VoiceFlow config path".to_string())?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create config dir: {}", e))?;
    }
    let payload = ShortcutFile {
        shortcut: canonical.to_string(),
    };
    let json = serde_json::to_string_pretty(&payload)
        .map_err(|e| format!("Failed to serialize shortcut: {}", e))?;
    fs::write(&path, json).map_err(|e| format!("Failed to save shortcut: {}", e))
}

fn map_key_to_vk(token: &str) -> Option<(u16, String, bool)> {
    let upper = token.trim().to_ascii_uppercase();
    match upper.as_str() {
        "SPACE" => Some((0x20, "Space".to_string(), false)),
        "TAB" => Some((0x09, "Tab".to_string(), false)),
        "BACKQUOTE" | "`" => Some((0xC0, "Backquote".to_string(), false)),
        "MINUS" | "-" => Some((0xBD, "Minus".to_string(), false)),
        "EQUAL" | "=" => Some((0xBB, "Equal".to_string(), false)),
        "BRACKETLEFT" | "[" => Some((0xDB, "BracketLeft".to_string(), false)),
        "BRACKETRIGHT" | "]" => Some((0xDD, "BracketRight".to_string(), false)),
        "BACKSLASH" | "\\" => Some((0xDC, "Backslash".to_string(), false)),
        "SEMICOLON" | ";" => Some((0xBA, "Semicolon".to_string(), false)),
        "QUOTE" | "'" => Some((0xDE, "Quote".to_string(), false)),
        "COMMA" | "," => Some((0xBC, "Comma".to_string(), false)),
        "PERIOD" | "." => Some((0xBE, "Period".to_string(), false)),
        "SLASH" | "/" => Some((0xBF, "Slash".to_string(), false)),
        "INSERT" => Some((0x2D, "Insert".to_string(), false)),
        "PAUSE" => Some((0x13, "Pause".to_string(), true)),
        "CAPSLOCK" => Some((0x14, "CapsLock".to_string(), false)),
        _ => {
            if upper.len() == 1 {
                let ch = upper.chars().next()?;
                if ch.is_ascii_uppercase() {
                    return Some((ch as u16, format!("Key{}", ch), false));
                }
                if ch.is_ascii_digit() {
                    return Some((ch as u16, format!("Digit{}", ch), false));
                }
            }
            if let Some(rest) = upper.strip_prefix("KEY") {
                if rest.len() == 1 {
                    let ch = rest.chars().next()?;
                    if ch.is_ascii_uppercase() {
                        return Some((ch as u16, format!("Key{}", ch), false));
                    }
                }
            }
            if let Some(rest) = upper.strip_prefix("DIGIT") {
                if rest.len() == 1 {
                    let ch = rest.chars().next()?;
                    if ch.is_ascii_digit() {
                        return Some((ch as u16, format!("Digit{}", ch), false));
                    }
                }
            }
            if let Some(num_str) = upper.strip_prefix('F') {
                if let Ok(num) = num_str.parse::<u16>() {
                    if (1..=12).contains(&num) {
                        return Some((0x6F + num, format!("F{}", num), true));
                    }
                }
            }
            None
        }
    }
}

pub fn parse_shortcut(raw: &str) -> Result<ShortcutSpec, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Shortcut cannot be empty".to_string());
    }

    let mut ctrl = false;
    let mut alt = false;
    let mut shift = false;
    let mut super_key = false;
    let mut key_info: Option<(u16, String, bool)> = None;

    for part in trimmed.split('+') {
        let token = part.trim();
        if token.is_empty() {
            continue;
        }
        match token.to_ascii_lowercase().as_str() {
            "ctrl" | "control" => ctrl = true,
            "alt" | "option" => alt = true,
            "shift" => shift = true,
            "super" | "cmd" | "command" | "meta" | "win" | "commandorcontrol" => {
                #[cfg(target_os = "macos")]
                if token.eq_ignore_ascii_case("commandorcontrol") {
                    super_key = true;
                } else {
                    super_key = true;
                }
                #[cfg(not(target_os = "macos"))]
                {
                    if token.eq_ignore_ascii_case("commandorcontrol") {
                        ctrl = true;
                    } else {
                        super_key = true;
                    }
                }
            }
            _ => {
                if key_info.is_some() {
                    return Err("Shortcut can only contain one primary key".to_string());
                }
                key_info = Some(
                    map_key_to_vk(token)
                        .ok_or_else(|| format!("Unsupported key '{}'", token))?,
                );
            }
        }
    }

    let (vk, key_token, is_function_key) =
        key_info.ok_or_else(|| "Please include a primary key (e.g. Space, K, F8)".to_string())?;

    if !ctrl && !alt && !shift && !super_key && !is_function_key {
        return Err("Include a modifier key (Ctrl, Alt, or Shift) or use a function key (F1–F12)".to_string());
    }

    #[cfg(target_os = "macos")]
    if super_key && !ctrl && !alt && !shift && vk == 0x20 {
        return Err("Command+Space is reserved by macOS Spotlight. Choose Option+Space or Control+Space instead.".to_string());
    }

    let mut parts: Vec<String> = Vec::new();
    if ctrl {
        parts.push("Control".to_string());
    }
    if alt {
        parts.push("Alt".to_string());
    }
    if shift {
        parts.push("Shift".to_string());
    }
    if super_key {
        parts.push("Super".to_string());
    }
    parts.push(key_token.clone());

    let canonical = parts.join("+");

    // Validate through Tauri's Shortcut parser so macOS/Linux registration always stays valid
    Shortcut::from_str(&canonical)
        .map_err(|_| format!("Invalid global shortcut combination: {}", canonical))?;

    Ok(ShortcutSpec {
        ctrl,
        alt,
        shift,
        super_key,
        vk,
        key_token,
        canonical,
    })
}

pub fn format_tray_label(shortcut: &str) -> String {
    let mut pretty_parts = Vec::new();
    for part in shortcut.split('+') {
        let p = match part.trim() {
            "Control" => "Ctrl",
            "Alt" => {
                #[cfg(target_os = "macos")]
                {
                    "Option"
                }
                #[cfg(not(target_os = "macos"))]
                {
                    "Alt"
                }
            }
            "Super" => {
                #[cfg(target_os = "macos")]
                {
                    "Cmd"
                }
                #[cfg(not(target_os = "macos"))]
                {
                    "Win"
                }
            }
            other => {
                if let Some(ch) = other.strip_prefix("Key") {
                    ch
                } else if let Some(d) = other.strip_prefix("Digit") {
                    d
                } else {
                    other
                }
            }
        };
        pretty_parts.push(p);
    }
    format!("Toggle Dictation ({})", pretty_parts.join("+"))
}
