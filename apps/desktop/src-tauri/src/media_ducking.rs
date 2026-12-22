use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioGuardConfig {
    pub media_ducking_mode: String, // "mute" | "duck" | "off"
}

impl Default for AudioGuardConfig {
    fn default() -> Self {
        Self {
            media_ducking_mode: "mute".to_string(),
        }
    }
}

static CONFIG_CACHE: OnceLock<Mutex<AudioGuardConfig>> = OnceLock::new();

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
    Some(base.join("VoiceFlow").join("audio_guard.json"))
}

fn load_config_from_disk() -> AudioGuardConfig {
    if let Some(path) = config_file_path() {
        if let Ok(raw) = fs::read_to_string(path) {
            if let Ok(parsed) = serde_json::from_str::<AudioGuardConfig>(&raw) {
                return parsed;
            }
        }
    }
    AudioGuardConfig::default()
}

fn config_lock() -> &'static Mutex<AudioGuardConfig> {
    CONFIG_CACHE.get_or_init(|| Mutex::new(load_config_from_disk()))
}

pub fn normalize_mode(mode: &str) -> &'static str {
    match mode.trim().to_lowercase().as_str() {
        "off" => "off",
        "duck" => "duck",
        _ => "mute",
    }
}

pub fn get_mode() -> String {
    config_lock()
        .lock()
        .map(|g| normalize_mode(&g.media_ducking_mode).to_string())
        .unwrap_or_else(|_| "mute".to_string())
}

pub fn set_mode(mode: &str) -> Result<String, String> {
    let normalized = normalize_mode(mode).to_string();
    let cfg = AudioGuardConfig {
        media_ducking_mode: normalized.clone(),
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

#[cfg(target_os = "windows")]
mod platform {
    use std::sync::{mpsc, OnceLock};
    use windows::core::Interface;
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eMultimedia, eRender, AudioSessionStateActive, IAudioSessionControl2,
        IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator, ISimpleAudioVolume,
        MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
        COINIT_MULTITHREADED,
    };

    enum DuckCmd {
        Duck(String),
        Restore,
        Shutdown(mpsc::Sender<()>),
    }

    struct DuckedSession {
        instance_id: String,
        was_muted: bool,
        original_volume: f32,
    }

    struct MutedEndpoint {
        device_id: String,
        was_muted: bool,
    }

    #[derive(Default)]
    struct GuardState {
        endpoints: Vec<MutedEndpoint>,
        sessions: Vec<DuckedSession>,
    }

    static WORKER_TX: OnceLock<mpsc::Sender<DuckCmd>> = OnceLock::new();

    fn get_worker_tx() -> &'static mpsc::Sender<DuckCmd> {
        WORKER_TX.get_or_init(|| {
            let (tx, rx) = mpsc::channel::<DuckCmd>();
            std::thread::spawn(move || unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
                let mut state = GuardState::default();

                while let Ok(cmd) = rx.recv() {
                    match cmd {
                        DuckCmd::Duck(mode) => {
                            if !state.endpoints.is_empty() || !state.sessions.is_empty() {
                                continue;
                            }
                            if mode == "off" {
                                continue;
                            }
                            state = silence_audio_com(&mode);
                        }
                        DuckCmd::Restore => {
                            if !state.endpoints.is_empty() || !state.sessions.is_empty() {
                                restore_audio_com(&state);
                                state = GuardState::default();
                            }
                        }
                        DuckCmd::Shutdown(ack) => {
                            if !state.endpoints.is_empty() || !state.sessions.is_empty() {
                                restore_audio_com(&state);
                            }
                            let _ = ack.send(());
                            break;
                        }
                    }
                }

                CoUninitialize();
            });
            tx
        })
    }

    unsafe fn collect_active_render_devices() -> Vec<IMMDevice> {
        let mut devices = Vec::new();
        unsafe {
            let enumerator: IMMDeviceEnumerator =
                match CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) {
                    Ok(e) => e,
                    Err(_) => return devices,
                };

            if let Ok(collection) = enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) {
                if let Ok(count) = collection.GetCount() {
                    for i in 0..count {
                        if let Ok(dev) = collection.Item(i) {
                            devices.push(dev);
                        }
                    }
                }
            }

            if devices.is_empty() {
                if let Ok(default_dev) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) {
                    devices.push(default_dev);
                }
            }
        }
        devices
    }

    unsafe fn get_device_id(device: &IMMDevice) -> Option<String> {
        unsafe {
            let pwstr = device.GetId().ok()?;
            let id = pwstr.to_string().ok()?;
            CoTaskMemFree(Some(pwstr.0 as *const _));
            if id.is_empty() {
                None
            } else {
                Some(id)
            }
        }
    }

    unsafe fn with_device_sessions<F>(device: &IMMDevice, mut f: F)
    where
        F: FnMut(String, ISimpleAudioVolume, u32, bool),
    {
        unsafe {
            let Ok(manager) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                return;
            };
            let Ok(session_enum) = manager.GetSessionEnumerator() else {
                return;
            };
            let Ok(count) = session_enum.GetCount() else {
                return;
            };

            let own_pid = std::process::id();

            for i in 0..count {
                let Ok(ctrl) = session_enum.GetSession(i) else {
                    continue;
                };
                let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                let pid = ctrl2.GetProcessId().unwrap_or(0);
                if pid == 0 || pid == own_pid {
                    continue;
                }
                let is_active = matches!(ctrl2.GetState(), Ok(s) if s == AudioSessionStateActive);
                let Ok(id_pwstr) = ctrl2.GetSessionInstanceIdentifier() else {
                    continue;
                };
                let instance_id = id_pwstr.to_string().unwrap_or_default();
                CoTaskMemFree(Some(id_pwstr.0 as *const _));

                if instance_id.is_empty() {
                    continue;
                }
                let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() else {
                    continue;
                };
                f(instance_id, vol, pid, is_active);
            }
        }
    }

    unsafe fn silence_audio_com(mode: &str) -> GuardState {
        let mut guard_state = GuardState::default();
        let should_mute = mode == "mute";

        unsafe {
            let devices = collect_active_render_devices();
            for device in devices {
                if should_mute {
                    if let (Some(device_id), Ok(ep_vol)) = (
                        get_device_id(&device),
                        device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None),
                    ) {
                        if let Ok(was_muted) = ep_vol.GetMute() {
                            if !was_muted.as_bool() && ep_vol.SetMute(true, std::ptr::null()).is_ok()
                            {
                                println!(
                                    "[AudioGuard] Muted output speaker endpoint ({})",
                                    device_id
                                );
                                guard_state.endpoints.push(MutedEndpoint {
                                    device_id,
                                    was_muted: false,
                                });
                            }
                        }
                    }
                }

                with_device_sessions(&device, |instance_id, vol, pid, is_active| {
                    if !is_active {
                        return;
                    }
                    let Ok(was_muted) = vol.GetMute() else {
                        return;
                    };
                    let Ok(original_volume) = vol.GetMasterVolume() else {
                        return;
                    };

                    if was_muted.as_bool() && should_mute {
                        return;
                    }
                    if !should_mute && (was_muted.as_bool() || original_volume <= 0.12) {
                        return;
                    }

                    let ok = if should_mute {
                        vol.SetMute(true, std::ptr::null()).is_ok()
                    } else {
                        vol.SetMasterVolume(0.10, std::ptr::null()).is_ok()
                    };

                    if ok {
                        println!(
                            "[AudioGuard] {} external playback session (pid={}, orig_vol={:.2})",
                            if should_mute { "Muted" } else { "Ducked" },
                            pid,
                            original_volume
                        );
                        guard_state.sessions.push(DuckedSession {
                            instance_id,
                            was_muted: was_muted.as_bool(),
                            original_volume,
                        });
                    }
                });
            }
        }

        guard_state
    }

    unsafe fn restore_audio_com(guard_state: &GuardState) {
        unsafe {
            let devices = collect_active_render_devices();
            for device in devices {
                if let Some(device_id) = get_device_id(&device) {
                    if let Some(saved_ep) = guard_state
                        .endpoints
                        .iter()
                        .find(|e| e.device_id == device_id)
                    {
                        if let Ok(ep_vol) =
                            device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
                        {
                            let _ = ep_vol.SetMute(saved_ep.was_muted, std::ptr::null());
                            println!(
                                "[AudioGuard] Restored output speaker endpoint ({})",
                                device_id
                            );
                        }
                    }
                }

                if !guard_state.sessions.is_empty() {
                    with_device_sessions(&device, |instance_id, vol, pid, _is_active| {
                        if let Some(saved) = guard_state
                            .sessions
                            .iter()
                            .find(|s| s.instance_id == instance_id)
                        {
                            let _ = vol.SetMasterVolume(saved.original_volume, std::ptr::null());
                            let _ = vol.SetMute(saved.was_muted, std::ptr::null());
                            println!(
                                "[AudioGuard] Restored external audio session (pid={}, vol={:.2})",
                                pid, saved.original_volume
                            );
                        }
                    });
                }
            }
        }
    }

    pub fn duck_active_sessions(mode: String) {
        if mode == "off" {
            return;
        }
        let _ = get_worker_tx().send(DuckCmd::Duck(mode));
    }

    pub fn restore_sessions() {
        if let Some(tx) = WORKER_TX.get() {
            let _ = tx.send(DuckCmd::Restore);
        }
    }

    pub fn shutdown_and_restore() {
        if let Some(tx) = WORKER_TX.get() {
            let (ack_tx, ack_rx) = mpsc::channel();
            if tx.send(DuckCmd::Shutdown(ack_tx)).is_ok() {
                let _ = ack_rx.recv_timeout(std::time::Duration::from_millis(500));
            }
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod platform {
    pub fn duck_active_sessions(_mode: String) {}
    pub fn restore_sessions() {}
    pub fn shutdown_and_restore() {}
}

pub fn duck_active_sessions() {
    let mode = get_mode();
    platform::duck_active_sessions(mode);
}

pub fn restore_sessions() {
    platform::restore_sessions();
}

pub fn shutdown_and_restore() {
    platform::shutdown_and_restore();
}
