use std::sync::atomic::{AtomicBool, AtomicPtr, AtomicU32, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter, Manager};
use crate::shortcut_config::ShortcutSpec;
use crate::window::{restore_foreground_window, AppState};
use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::Threading::{
    GetCurrentThread, GetCurrentThreadId, SetThreadPriority, THREAD_PRIORITY_ABOVE_NORMAL,
};
use windows_sys::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, VK_CONTROL, VK_ESCAPE, VK_LCONTROL, VK_LMENU, VK_LSHIFT, VK_LWIN, VK_MENU,
    VK_RCONTROL, VK_RETURN, VK_RMENU, VK_RSHIFT, VK_RWIN, VK_SHIFT,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetForegroundWindow, GetMessageW, PeekMessageW,
    SetWindowsHookExW, TranslateMessage, UnhookWindowsHookEx, EVENT_SYSTEM_FOREGROUND,
    KBDLLHOOKSTRUCT, MSG, PM_NOREMOVE, WH_KEYBOARD_LL, WINEVENT_OUTOFCONTEXT, WM_KEYDOWN, WM_KEYUP,
    WM_SYSKEYDOWN, WM_SYSKEYUP,
};

static HOOK_THREAD_ID: AtomicU32 = AtomicU32::new(0);
static APP_HANDLE: OnceLock<AppHandle> = OnceLock::new();
static CURRENT_HOOK: AtomicPtr<std::ffi::c_void> = AtomicPtr::new(std::ptr::null_mut());
pub static IS_OVERLAY_ACTIVE: AtomicBool = AtomicBool::new(false);
static PUSH_TO_TALK_HOLDING: AtomicBool = AtomicBool::new(false);
static RECORDING_PAUSED: AtomicBool = AtomicBool::new(false);
static PRESS_START_TIME: Mutex<Option<std::time::Instant>> = Mutex::new(None);

const FLAG_CTRL: u32 = 1 << 0;
const FLAG_ALT: u32 = 1 << 1;
const FLAG_SHIFT: u32 = 1 << 2;
const FLAG_SUPER: u32 = 1 << 3;

// Default: Control+Space (FLAG_CTRL | VK_SPACE 0x20)
static PACKED_SHORTCUT: AtomicU32 = AtomicU32::new((FLAG_CTRL << 16) | 0x20);

fn pack_spec(spec: &ShortcutSpec) -> u32 {
    let mut flags: u32 = 0;
    if spec.ctrl {
        flags |= FLAG_CTRL;
    }
    if spec.alt {
        flags |= FLAG_ALT;
    }
    if spec.shift {
        flags |= FLAG_SHIFT;
    }
    if spec.super_key {
        flags |= FLAG_SUPER;
    }
    (flags << 16) | (spec.vk as u32)
}

pub fn update_shortcut(spec: &ShortcutSpec) {
    PACKED_SHORTCUT.store(pack_spec(spec), Ordering::SeqCst);
    PUSH_TO_TALK_HOLDING.store(false, Ordering::SeqCst);
    println!("[KeyboardHook] Updated active Windows hotkey to '{}'", spec.canonical);
}

pub fn set_recording_paused(paused: bool) {
    RECORDING_PAUSED.store(paused, Ordering::SeqCst);
}

pub fn set_overlay_active(active: bool) {
    IS_OVERLAY_ACTIVE.store(active, Ordering::SeqCst);
    println!("[Rust Hook] set_overlay_active: {}", active);
}

pub fn is_overlay_active() -> bool {
    IS_OVERLAY_ACTIVE.load(Ordering::SeqCst)
}

unsafe extern "system" fn win_event_proc(
    _h_win_event_hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    _id_object: i32,
    _id_child: i32,
    _id_event_thread: u32,
    _dwms_event_time: u32,
) {
    if event == EVENT_SYSTEM_FOREGROUND && !hwnd.is_null() {
        if let Some(app) = APP_HANDLE.get() {
            let app_clone = app.clone();
            let hwnd_val = hwnd as isize;
            std::thread::spawn(move || {
                crate::quiet_apps::evaluate_foreground_hwnd(&app_clone, hwnd_val);
            });
        }
    }
}

pub fn init_keyboard_hook(app: AppHandle) {
    let _ = APP_HANDLE.set(app.clone());

    let initial_hwnd = unsafe { GetForegroundWindow() };
    if !initial_hwnd.is_null() {
        crate::quiet_apps::evaluate_foreground_hwnd(&app, initial_hwnd as isize);
    }

    std::thread::spawn(|| {
        unsafe {
            let tid = GetCurrentThreadId();
            HOOK_THREAD_ID.store(tid, Ordering::SeqCst);

            // Above-normal priority keeps shortcut detection snappy without starving foreground apps
            SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_ABOVE_NORMAL);

            // Force creation of Win32 message queue for this thread
            let mut msg: MSG = std::mem::zeroed();
            PeekMessageW(&mut msg, std::ptr::null_mut(), 0, 0, PM_NOREMOVE);

            let new_hook = SetWindowsHookExW(
                WH_KEYBOARD_LL,
                Some(low_level_keyboard_proc),
                std::ptr::null_mut(),
                0,
            );
            CURRENT_HOOK.store(new_hook as _, Ordering::SeqCst);

            let event_hook = SetWinEventHook(
                EVENT_SYSTEM_FOREGROUND,
                EVENT_SYSTEM_FOREGROUND,
                std::ptr::null_mut(),
                Some(win_event_proc),
                0,
                0,
                WINEVENT_OUTOFCONTEXT,
            );
            println!("[Rust Hook] System-wide low-level keyboard & foreground hooks ACTIVATED (handle: {:p})", new_hook);

            while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }

            if !event_hook.is_null() {
                UnhookWinEvent(event_hook);
            }
            let hook = CURRENT_HOOK.swap(std::ptr::null_mut(), Ordering::SeqCst);
            if !hook.is_null() {
                UnhookWindowsHookEx(hook as _);
            }
        }
    });
}

pub fn set_hook_active(active: bool) {
    set_overlay_active(active);
}

pub fn is_hook_active() -> bool {
    !CURRENT_HOOK.load(Ordering::SeqCst).is_null()
}

unsafe fn is_any_key_down(keys: &[u16]) -> bool {
    unsafe {
        keys.iter().any(|&k| GetAsyncKeyState(k as i32) < 0)
    }
}

fn vk_matches_active_modifier(vk: u16, flags: u32) -> bool {
    if (flags & FLAG_CTRL) != 0 && (vk == VK_CONTROL || vk == VK_LCONTROL || vk == VK_RCONTROL) {
        return true;
    }
    if (flags & FLAG_ALT) != 0 && (vk == VK_MENU || vk == VK_LMENU || vk == VK_RMENU) {
        return true;
    }
    if (flags & FLAG_SHIFT) != 0 && (vk == VK_SHIFT || vk == VK_LSHIFT || vk == VK_RSHIFT) {
        return true;
    }
    if (flags & FLAG_SUPER) != 0 && (vk == VK_LWIN || vk == VK_RWIN) {
        return true;
    }
    false
}

unsafe extern "system" fn low_level_keyboard_proc(
    code: i32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    unsafe {
        if code >= 0 && !RECORDING_PAUSED.load(Ordering::SeqCst) {
            if crate::quiet_apps::is_auto_paused() && !IS_OVERLAY_ACTIVE.load(Ordering::SeqCst) {
                return CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam);
            }

            let msg = wparam as u32;
            let kbd = *(lparam as *const KBDLLHOOKSTRUCT);
            let vk = kbd.vkCode as u16;

            let packed = PACKED_SHORTCUT.load(Ordering::SeqCst);
            let target_vk = (packed & 0xFFFF) as u16;
            let flags = packed >> 16;

            // 1. Push-to-Talk and Global Shortcut Handler
            if msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN {
                if vk == target_vk {
                    let ctrl_down = is_any_key_down(&[VK_CONTROL, VK_LCONTROL, VK_RCONTROL]);
                    let alt_down = is_any_key_down(&[VK_MENU, VK_LMENU, VK_RMENU]);
                    let shift_down = is_any_key_down(&[VK_SHIFT, VK_LSHIFT, VK_RSHIFT]);
                    let super_down = is_any_key_down(&[VK_LWIN, VK_RWIN]);

                    let modifiers_match = ctrl_down == ((flags & FLAG_CTRL) != 0)
                        && alt_down == ((flags & FLAG_ALT) != 0)
                        && shift_down == ((flags & FLAG_SHIFT) != 0)
                        && super_down == ((flags & FLAG_SUPER) != 0);

                    if modifiers_match {
                        let was_holding = PUSH_TO_TALK_HOLDING.swap(true, Ordering::SeqCst);
                        if !was_holding {
                            if let Ok(mut guard) = PRESS_START_TIME.lock() {
                                *guard = Some(std::time::Instant::now());
                            }

                            if let Some(app) = APP_HANDLE.get() {
                                let app_clone = app.clone();
                                let is_active = IS_OVERLAY_ACTIVE.load(Ordering::SeqCst);

                                if is_active {
                                    println!("[KeyboardHook] Dictation shortcut pressed while overlay active: toggling overlay off");
                                    std::thread::spawn(move || {
                                        crate::toggle_overlay(app_clone);
                                    });
                                } else {
                                    println!("[KeyboardHook] Dictation shortcut pressed: activating overlay");
                                    std::thread::spawn(move || {
                                        crate::show_overlay(app_clone);
                                    });
                                }
                            }
                        }
                        // Consume primary keydown so characters/spaces are never typed into active document
                        return 1;
                    }
                }
            } else if msg == WM_KEYUP || msg == WM_SYSKEYUP {
                if PUSH_TO_TALK_HOLDING.load(Ordering::SeqCst)
                    && (vk == target_vk || vk_matches_active_modifier(vk, flags))
                {
                    PUSH_TO_TALK_HOLDING.store(false, Ordering::SeqCst);
                    let elapsed = if let Ok(mut guard) = PRESS_START_TIME.lock() {
                        guard.take().map(|start| start.elapsed())
                    } else {
                        None
                    };

                    if let Some(duration) = elapsed {
                        if duration >= std::time::Duration::from_millis(350) {
                            println!(
                                "[KeyboardHook] [Push-to-Talk] Released after {}ms! Submitting recording...",
                                duration.as_millis()
                            );
                            if let Some(app) = APP_HANDLE.get() {
                                let app_clone = app.clone();
                                std::thread::spawn(move || {
                                    let _ = app_clone.emit("overlay:submit", ());
                                    if let Some(overlay) = app_clone.get_webview_window("overlay") {
                                        let _ = overlay.emit("overlay:submit", ());
                                    }
                                });
                            }
                        } else {
                            println!(
                                "[KeyboardHook] [Shortcut] Quick tap detected ({}ms). Overlay remains open for dictation.",
                                duration.as_millis()
                            );
                        }
                    }
                    return 1; // Consume keyup
                }
            }

            // 2. Active Overlay Hotkeys (Enter = Submit, Escape = Hide/Cancel)
            if IS_OVERLAY_ACTIVE.load(Ordering::SeqCst) && (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN) {
                if vk == VK_RETURN {
                    println!("[KeyboardHook] VK_RETURN intercepted while overlay active! Emitting overlay:submit");
                    if let Some(app) = APP_HANDLE.get() {
                        let app_clone = app.clone();
                        std::thread::spawn(move || {
                            let _ = app_clone.emit("overlay:submit", ());
                            if let Some(overlay) = app_clone.get_webview_window("overlay") {
                                let _ = overlay.emit("overlay:submit", ());
                            }
                        });
                    }
                    return 1; // Consume Enter key so newline is not typed into document
                }

                if vk == VK_ESCAPE {
                    println!("[KeyboardHook] VK_ESCAPE intercepted while overlay active! Hiding overlay and restoring focus");
                    set_overlay_active(false);
                    crate::media_ducking::restore_sessions();
                    if let Some(app) = APP_HANDLE.get() {
                        let app_clone = app.clone();
                        std::thread::spawn(move || {
                            let _ = app_clone.emit("overlay:hide", ());
                            if let Some(overlay) = app_clone.get_webview_window("overlay") {
                                let _ = overlay.emit("overlay:hide", ());
                                crate::hide_overlay_window(&overlay);
                            }
                            let state = app_clone.state::<AppState>();
                            if let Ok(mut guard) = state.previous_hwnd.lock() {
                                if let Some(hwnd) = guard.take() {
                                    println!("[KeyboardHook] Restoring previous foreground window: {:x}", hwnd);
                                    restore_foreground_window(hwnd);
                                }
                            }
                        });
                    }
                    return 1; // Consume Escape key
                }
            }
        }

        CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam)
    }
}
