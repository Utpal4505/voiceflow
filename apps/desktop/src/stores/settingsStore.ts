import { create } from "zustand";
import { AudioDevice, getAudioInputDevices, onAudioDeviceChange } from "../utils/audioDevices";
import { isTelemetryEnabled, setTelemetryEnabled } from "../lib/telemetry";
import { emit, listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import {
  AppModeRule,
  DEFAULT_APP_MODE_RULES,
  DEFAULT_OUTPUT_CLEANUP_CONFIG,
  OutputCleanupConfig,
} from "@voiceflow/contracts";
import { getDefaultShortcutString } from "../utils/platform";

export type WakeWordPhrase = "hey_voiceflow" | "hey_flow" | "both";
export type EnglishEnginePreference = "auto" | "whisper";
export type OverlayPosition = "top-center" | "center" | "bottom-center";
export type MediaDuckingMode = "mute" | "duck" | "off";

interface WakeWordConfig {
  enabled: boolean;
  phrase: string;
  sensitivity: number;
}

interface EnrollmentInfo {
  hasHeyVoiceflow: boolean;
  hasHeyFlow: boolean;
  heyVoiceflowUpdatedAt: number;
  heyFlowUpdatedAt: number;
}

export interface QuietAppsConfig {
  autoPauseProctored: boolean;
  autoPauseFullscreen: boolean;
  excludedApps: string[];
}

export interface AutoPauseStatus {
  paused: boolean;
  reason: string | null;
}

interface SettingsState {
  selectedDeviceId: string;
  availableDevices: AudioDevice[];
  telemetryEnabled: boolean;
  wakeWordEnabled: boolean;
  wakeWordPhrase: WakeWordPhrase;
  wakeWordSensitivity: number;
  enrollmentInfo: EnrollmentInfo;
  voiceActionsEnabled: boolean;
  englishEnginePreference: EnglishEnginePreference;
  globalShortcut: string;
  autoSubmitDelayMs: number;
  autoPasteEnabled: boolean;
  outputConfig: OutputCleanupConfig;
  appModeRules: AppModeRule[];
  quietAppsConfig: QuietAppsConfig;
  autoPauseStatus: AutoPauseStatus;
  overlayPosition: OverlayPosition;
  mediaDuckingMode: MediaDuckingMode;
  voiceIsolationEnabled: boolean;

  setSelectedDeviceId: (id: string) => void;
  setTelemetryEnabled: (enabled: boolean) => void;
  setWakeWordEnabled: (enabled: boolean) => Promise<void>;
  setWakeWordPhrase: (phrase: WakeWordPhrase) => Promise<void>;
  setWakeWordSensitivity: (sensitivity: number) => Promise<void>;
  setVoiceActionsEnabled: (enabled: boolean) => void;
  setEnglishEnginePreference: (pref: EnglishEnginePreference) => void;
  setGlobalShortcut: (shortcut: string) => Promise<string>;
  setAutoSubmitDelayMs: (delayMs: number) => void;
  setAutoPasteEnabled: (enabled: boolean) => void;
  setOutputConfig: (partial: Partial<OutputCleanupConfig>) => void;
  addReplacement: (from: string, to: string) => void;
  toggleReplacement: (id: string) => void;
  removeReplacement: (id: string) => void;
  updateAppModeRule: (id: string, partial: Partial<AppModeRule>) => void;
  setQuietAppsConfig: (partial: Partial<QuietAppsConfig>) => Promise<void>;
  addExcludedApp: (appName: string) => Promise<void>;
  removeExcludedApp: (appName: string) => Promise<void>;
  setOverlayPosition: (position: OverlayPosition) => Promise<void>;
  setMediaDuckingMode: (mode: MediaDuckingMode) => Promise<void>;
  setVoiceIsolationEnabled: (enabled: boolean) => void;
  refreshDevices: () => Promise<void>;
  refreshEnrollment: () => Promise<void>;
  resetEnrollment: (phrase: string) => Promise<void>;
  initDeviceListener: () => () => void;
}

const STORAGE_KEY_MIC = "voiceflow_selected_mic";
const STORAGE_KEY_WW_ENABLED = "voiceflow_wakeword_enabled";
const STORAGE_KEY_WW_PHRASE = "voiceflow_wakeword_phrase";
const STORAGE_KEY_WW_SENSITIVITY = "voiceflow_wakeword_sensitivity";
const STORAGE_KEY_VOICE_ACTIONS = "voiceflow_voice_actions_enabled";
const STORAGE_KEY_ENGLISH_ENGINE = "voiceflow_english_engine";
const STORAGE_KEY_SHORTCUT = "voiceflow_global_shortcut";
const STORAGE_KEY_SUBMIT_DELAY = "voiceflow_auto_submit_delay_ms";
const STORAGE_KEY_AUTO_PASTE = "voiceflow_auto_paste_enabled";
const STORAGE_KEY_OUTPUT_CONFIG = "voiceflow_output_config";
const STORAGE_KEY_APP_MODES = "voiceflow_app_mode_rules";
const STORAGE_KEY_OVERLAY_POSITION = "voiceflow_overlay_position";
const STORAGE_KEY_MEDIA_DUCKING = "voiceflow_media_ducking_mode";
const STORAGE_KEY_VOICE_ISOLATION = "voiceflow_voice_isolation";

function loadInitialOverlayPosition(): OverlayPosition {
  if (typeof window === "undefined") return "bottom-center";
  const raw = localStorage.getItem(STORAGE_KEY_OVERLAY_POSITION);
  return raw === "top-center" || raw === "center" ? raw : "bottom-center";
}

function loadInitialMediaDucking(): MediaDuckingMode {
  if (typeof window === "undefined") return "mute";
  const raw = localStorage.getItem(STORAGE_KEY_MEDIA_DUCKING);
  return raw === "duck" || raw === "off" ? raw : "mute";
}

function loadInitialOutputConfig(): OutputCleanupConfig {
  if (typeof window === "undefined") return DEFAULT_OUTPUT_CLEANUP_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_OUTPUT_CONFIG);
    if (!raw) return DEFAULT_OUTPUT_CLEANUP_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_OUTPUT_CLEANUP_CONFIG,
      ...parsed,
      replacements: Array.isArray(parsed?.replacements) ? parsed.replacements : [],
    };
  } catch {
    return DEFAULT_OUTPUT_CLEANUP_CONFIG;
  }
}

function loadInitialAppModeRules(): AppModeRule[] {
  if (typeof window === "undefined") return DEFAULT_APP_MODE_RULES;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_APP_MODES);
    if (!raw) return DEFAULT_APP_MODE_RULES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_APP_MODE_RULES;
    return parsed;
  } catch {
    return DEFAULT_APP_MODE_RULES;
  }
}

function loadInitialEnglishEngine(): EnglishEnginePreference {
  if (typeof window === "undefined") return "auto";
  return localStorage.getItem(STORAGE_KEY_ENGLISH_ENGINE) === "whisper" ? "whisper" : "auto";
}

function loadInitialShortcut(): string {
  if (typeof window === "undefined") return getDefaultShortcutString();
  return localStorage.getItem(STORAGE_KEY_SHORTCUT) || getDefaultShortcutString();
}

function loadInitialSubmitDelay(): number {
  if (typeof window === "undefined") return 2200;
  const raw = Number(localStorage.getItem(STORAGE_KEY_SUBMIT_DELAY));
  return Number.isFinite(raw) && raw >= 1000 && raw <= 3500 ? raw : 2200;
}

let isMonitoringInitialized = false;

function loadInitialWakeWordState() {
  if (typeof window === "undefined") {
    return { enabled: false, phrase: "hey_voiceflow" as WakeWordPhrase, sensitivity: 0.5 };
  }
  const enabled = localStorage.getItem(STORAGE_KEY_WW_ENABLED) === "true";
  const phrase = (localStorage.getItem(STORAGE_KEY_WW_PHRASE) as WakeWordPhrase) || "hey_voiceflow";
  const rawSens = localStorage.getItem(STORAGE_KEY_WW_SENSITIVITY);
  const sensitivity = rawSens ? parseFloat(rawSens) : 0.5;
  return { enabled, phrase, sensitivity: isNaN(sensitivity) ? 0.5 : sensitivity };
}

async function syncWakeWordToRust(enabled: boolean, phrase: WakeWordPhrase, sensitivity: number) {
  try {
    await invoke("set_wake_word_config", {
      config: {
        enabled,
        phrase,
        sensitivity,
      },
    });
    console.log("[SettingsStore] Synchronized wake-word config to Rust engine:", { enabled, phrase, sensitivity });
  } catch (err) {
    console.warn("[SettingsStore] Failed to sync wake-word config to Tauri:", err);
  }
}

function startGlobalDeviceMonitoring() {
  if (isMonitoringInitialized || typeof window === "undefined") return;
  isMonitoringInitialized = true;

  // 1. Initial query of audio hardware devices & enrollment status
  useSettingsStore.getState().refreshDevices();
  useSettingsStore.getState().refreshEnrollment();

  // 2. Sync initial wake word configuration & saved shortcut from Rust disk config
  const initialWw = loadInitialWakeWordState();
  if (initialWw.enabled) {
    syncWakeWordToRust(initialWw.enabled, initialWw.phrase, initialWw.sensitivity);
  }
  invoke<string>("get_global_shortcut")
    .then((rustShortcut) => {
      if (rustShortcut) {
        localStorage.setItem(STORAGE_KEY_SHORTCUT, rustShortcut);
        useSettingsStore.setState({ globalShortcut: rustShortcut });
      }
    })
    .catch(() => {});

  invoke<QuietAppsConfig>("get_quiet_apps_config")
    .then((cfg) => {
      if (cfg) {
        useSettingsStore.setState({ quietAppsConfig: cfg });
      }
    })
    .catch(() => {});

  invoke<AutoPauseStatus>("get_auto_pause_status")
    .then((status) => {
      if (status) {
        useSettingsStore.setState({ autoPauseStatus: status });
      }
    })
    .catch(() => {});

  invoke<string>("get_overlay_position")
    .then((pos) => {
      if (pos === "top-center" || pos === "center" || pos === "bottom-center") {
        localStorage.setItem(STORAGE_KEY_OVERLAY_POSITION, pos);
        useSettingsStore.setState({ overlayPosition: pos });
      }
    })
    .catch(() => {});

  invoke<string>("get_media_ducking_mode")
    .then((mode) => {
      if (mode === "mute" || mode === "duck" || mode === "off") {
        localStorage.setItem(STORAGE_KEY_MEDIA_DUCKING, mode);
        useSettingsStore.setState({ mediaDuckingMode: mode });
      }
    })
    .catch(() => {});

  // 3. Hardware change listener (Bluetooth connects/disconnects, USB mics)
  onAudioDeviceChange(() => {
    console.log("[SettingsStore] Audio hardware change detected, refreshing devices...");
    useSettingsStore.getState().refreshDevices();
  });

  // 4. Cross-webview sync via Tauri events
  try {
    listen<{ deviceId: string }>("settings:mic-changed", (event) => {
      const newId = event.payload?.deviceId;
      if (newId && useSettingsStore.getState().selectedDeviceId !== newId) {
        console.log("[SettingsStore] Received cross-window mic change event:", newId);
        useSettingsStore.setState({ selectedDeviceId: newId });
      }
    }).catch(() => {});

    listen<WakeWordConfig>("wake-word:config-changed", (event) => {
      const payload = event.payload;
      if (payload) {
        console.log("[SettingsStore] Received cross-window wake-word config event:", payload);
        useSettingsStore.setState({
          wakeWordEnabled: payload.enabled,
          wakeWordPhrase: (payload.phrase as WakeWordPhrase) || "hey_voiceflow",
          wakeWordSensitivity: payload.sensitivity,
        });
      }
    }).catch(() => {});

    listen<{ enabled: boolean }>("settings:voice-actions-changed", (event) => {
      if (typeof event.payload?.enabled === "boolean") {
        console.log("[SettingsStore] Received cross-window voice actions change:", event.payload.enabled);
        useSettingsStore.setState({ voiceActionsEnabled: event.payload.enabled });
      }
    }).catch(() => {});

    listen<{ preference: EnglishEnginePreference }>("settings:english-engine-changed", (event) => {
      const pref = event.payload?.preference;
      if (pref === "auto" || pref === "whisper") {
        useSettingsStore.setState({ englishEnginePreference: pref });
      }
    }).catch(() => {});

    listen<string>("settings:shortcut-changed", (event) => {
      if (event.payload) {
        localStorage.setItem(STORAGE_KEY_SHORTCUT, event.payload);
        useSettingsStore.setState({ globalShortcut: event.payload });
      }
    }).catch(() => {});

    listen<{ delayMs: number }>("settings:auto-submit-delay-changed", (event) => {
      const delayMs = event.payload?.delayMs;
      if (typeof delayMs === "number" && delayMs >= 1000 && delayMs <= 3500) {
        useSettingsStore.setState({ autoSubmitDelayMs: delayMs });
      }
    }).catch(() => {});

    listen<{ enabled: boolean }>("settings:auto-paste-changed", (event) => {
      if (typeof event.payload?.enabled === "boolean") {
        useSettingsStore.setState({ autoPasteEnabled: event.payload.enabled });
      }
    }).catch(() => {});

    listen<OutputCleanupConfig>("settings:output-config-changed", (event) => {
      if (event.payload) {
        localStorage.setItem(STORAGE_KEY_OUTPUT_CONFIG, JSON.stringify(event.payload));
        useSettingsStore.setState({ outputConfig: event.payload });
      }
    }).catch(() => {});

    listen<AppModeRule[]>("settings:app-modes-changed", (event) => {
      if (Array.isArray(event.payload)) {
        localStorage.setItem(STORAGE_KEY_APP_MODES, JSON.stringify(event.payload));
        useSettingsStore.setState({ appModeRules: event.payload });
      }
    }).catch(() => {});

    listen<QuietAppsConfig>("settings:quiet-apps-changed", (event) => {
      if (event.payload) {
        useSettingsStore.setState({ quietAppsConfig: event.payload });
      }
    }).catch(() => {});

    listen<AutoPauseStatus>("app:auto-pause-changed", (event) => {
      if (event.payload) {
        useSettingsStore.setState({ autoPauseStatus: event.payload });
      }
    }).catch(() => {});

    listen<OverlayPosition>("settings:overlay-position-changed", (event) => {
      const pos = event.payload;
      if (pos === "top-center" || pos === "center" || pos === "bottom-center") {
        localStorage.setItem(STORAGE_KEY_OVERLAY_POSITION, pos);
        useSettingsStore.setState({ overlayPosition: pos });
      }
    }).catch(() => {});

    listen<MediaDuckingMode>("settings:media-ducking-changed", (event) => {
      const mode = event.payload;
      if (mode === "mute" || mode === "duck" || mode === "off") {
        localStorage.setItem(STORAGE_KEY_MEDIA_DUCKING, mode);
        useSettingsStore.setState({ mediaDuckingMode: mode });
      }
    }).catch(() => {});

    listen<{ enabled: boolean }>("settings:voice-isolation-changed", (event) => {
      if (typeof event.payload?.enabled === "boolean") {
        localStorage.setItem(STORAGE_KEY_VOICE_ISOLATION, String(event.payload.enabled));
        useSettingsStore.setState({ voiceIsolationEnabled: event.payload.enabled });
      }
    }).catch(() => {});

    listen("wake-word:calibration-complete", () => {
      console.log("[SettingsStore] Calibration complete event received, refreshing enrollment info");
      useSettingsStore.getState().refreshEnrollment();
    }).catch(() => {});
  } catch {
    // Non-Tauri browser preview
  }

  // 5. Cross-window storage event fallback
  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key === STORAGE_KEY_MIC && e.newValue && e.newValue !== useSettingsStore.getState().selectedDeviceId) {
      useSettingsStore.setState({ selectedDeviceId: e.newValue });
    }
  });
}

const initialWw = loadInitialWakeWordState();

export const useSettingsStore = create<SettingsState>((set, get) => ({
  selectedDeviceId: typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY_MIC) || "default" : "default",
  availableDevices: [],
  telemetryEnabled: isTelemetryEnabled(),
  wakeWordEnabled: initialWw.enabled,
  wakeWordPhrase: initialWw.phrase,
  wakeWordSensitivity: initialWw.sensitivity,
  voiceActionsEnabled: typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY_VOICE_ACTIONS) !== "false" : true,
  englishEnginePreference: loadInitialEnglishEngine(),
  globalShortcut: loadInitialShortcut(),
  autoSubmitDelayMs: loadInitialSubmitDelay(),
  autoPasteEnabled: typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY_AUTO_PASTE) !== "false" : true,
  outputConfig: loadInitialOutputConfig(),
  appModeRules: loadInitialAppModeRules(),
  quietAppsConfig: {
    autoPauseProctored: true,
    autoPauseFullscreen: false,
    excludedApps: [],
  },
  autoPauseStatus: {
    paused: false,
    reason: null,
  },
  overlayPosition: loadInitialOverlayPosition(),
  mediaDuckingMode: loadInitialMediaDucking(),
  voiceIsolationEnabled:
    typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY_VOICE_ISOLATION) !== "false" : true,
  enrollmentInfo: {
    hasHeyVoiceflow: false,
    hasHeyFlow: false,
    heyVoiceflowUpdatedAt: 0,
    heyFlowUpdatedAt: 0,
  },

  setSelectedDeviceId: (id: string) => {
    localStorage.setItem(STORAGE_KEY_MIC, id);
    set({ selectedDeviceId: id });
    try {
      emit("settings:mic-changed", { deviceId: id }).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  setTelemetryEnabled: (enabled: boolean) => {
    setTelemetryEnabled(enabled);
    set({ telemetryEnabled: enabled });
  },

  setVoiceActionsEnabled: (enabled: boolean) => {
    localStorage.setItem(STORAGE_KEY_VOICE_ACTIONS, String(enabled));
    set({ voiceActionsEnabled: enabled });
    try {
      emit("settings:voice-actions-changed", { enabled }).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  setEnglishEnginePreference: (preference: EnglishEnginePreference) => {
    localStorage.setItem(STORAGE_KEY_ENGLISH_ENGINE, preference);
    set({ englishEnginePreference: preference });
    try {
      emit("settings:english-engine-changed", { preference }).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  setGlobalShortcut: async (shortcut: string) => {
    const canonical = await invoke<string>("set_global_shortcut", { shortcut });
    localStorage.setItem(STORAGE_KEY_SHORTCUT, canonical);
    set({ globalShortcut: canonical });
    return canonical;
  },

  setAutoSubmitDelayMs: (delayMs: number) => {
    const clamped = Math.min(3500, Math.max(1000, Math.round(delayMs)));
    localStorage.setItem(STORAGE_KEY_SUBMIT_DELAY, String(clamped));
    set({ autoSubmitDelayMs: clamped });
    try {
      emit("settings:auto-submit-delay-changed", { delayMs: clamped }).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  setAutoPasteEnabled: (enabled: boolean) => {
    localStorage.setItem(STORAGE_KEY_AUTO_PASTE, String(enabled));
    set({ autoPasteEnabled: enabled });
    try {
      emit("settings:auto-paste-changed", { enabled }).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  setOutputConfig: (partial: Partial<OutputCleanupConfig>) => {
    const updated: OutputCleanupConfig = { ...get().outputConfig, ...partial };
    localStorage.setItem(STORAGE_KEY_OUTPUT_CONFIG, JSON.stringify(updated));
    set({ outputConfig: updated });
    try {
      emit("settings:output-config-changed", updated).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  addReplacement: (from: string, to: string) => {
    const cleanFrom = from.trim();
    const cleanTo = to.trim();
    if (!cleanFrom || !cleanTo) return;
    const current = get().outputConfig;
    const updated: OutputCleanupConfig = {
      ...current,
      replacements: [
        { id: crypto.randomUUID(), from: cleanFrom, to: cleanTo, enabled: true },
        ...current.replacements,
      ],
    };
    localStorage.setItem(STORAGE_KEY_OUTPUT_CONFIG, JSON.stringify(updated));
    set({ outputConfig: updated });
    try {
      emit("settings:output-config-changed", updated).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  toggleReplacement: (id: string) => {
    const current = get().outputConfig;
    const updated: OutputCleanupConfig = {
      ...current,
      replacements: current.replacements.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    };
    localStorage.setItem(STORAGE_KEY_OUTPUT_CONFIG, JSON.stringify(updated));
    set({ outputConfig: updated });
    try {
      emit("settings:output-config-changed", updated).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  removeReplacement: (id: string) => {
    const current = get().outputConfig;
    const updated: OutputCleanupConfig = {
      ...current,
      replacements: current.replacements.filter((r) => r.id !== id),
    };
    localStorage.setItem(STORAGE_KEY_OUTPUT_CONFIG, JSON.stringify(updated));
    set({ outputConfig: updated });
    try {
      emit("settings:output-config-changed", updated).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  updateAppModeRule: (id: string, partial: Partial<AppModeRule>) => {
    const updated = get().appModeRules.map((rule) => (rule.id === id ? { ...rule, ...partial } : rule));
    localStorage.setItem(STORAGE_KEY_APP_MODES, JSON.stringify(updated));
    set({ appModeRules: updated });
    try {
      emit("settings:app-modes-changed", updated).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  setQuietAppsConfig: async (partial: Partial<QuietAppsConfig>) => {
    const nextConfig: QuietAppsConfig = {
      ...get().quietAppsConfig,
      ...partial,
    };
    set({ quietAppsConfig: nextConfig });
    try {
      const saved = await invoke<QuietAppsConfig>("set_quiet_apps_config", {
        config: nextConfig,
      });
      set({ quietAppsConfig: saved });
    } catch {
      // In browser preview
    }
  },

  addExcludedApp: async (appName: string) => {
    const clean = appName.trim();
    if (!clean) return;
    const current = get().quietAppsConfig;
    if (current.excludedApps.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      return;
    }
    await get().setQuietAppsConfig({
      excludedApps: [...current.excludedApps, clean],
    });
  },

  removeExcludedApp: async (appName: string) => {
    const current = get().quietAppsConfig;
    await get().setQuietAppsConfig({
      excludedApps: current.excludedApps.filter((a) => a !== appName),
    });
  },

  setOverlayPosition: async (position: OverlayPosition) => {
    localStorage.setItem(STORAGE_KEY_OVERLAY_POSITION, position);
    set({ overlayPosition: position });
    try {
      const saved = await invoke<string>("set_overlay_position", { position });
      if (saved === "top-center" || saved === "center" || saved === "bottom-center") {
        set({ overlayPosition: saved });
      }
    } catch {
      try {
        emit("settings:overlay-position-changed", position).catch(() => {});
      } catch {
        // In browser preview
      }
    }
  },

  setMediaDuckingMode: async (mode: MediaDuckingMode) => {
    localStorage.setItem(STORAGE_KEY_MEDIA_DUCKING, mode);
    set({ mediaDuckingMode: mode });
    try {
      const saved = await invoke<string>("set_media_ducking_mode", { mode });
      if (saved === "mute" || saved === "duck" || saved === "off") {
        set({ mediaDuckingMode: saved });
      }
    } catch {
      try {
        emit("settings:media-ducking-changed", mode).catch(() => {});
      } catch {
        // In browser preview
      }
    }
  },

  setVoiceIsolationEnabled: (enabled: boolean) => {
    localStorage.setItem(STORAGE_KEY_VOICE_ISOLATION, String(enabled));
    set({ voiceIsolationEnabled: enabled });
    try {
      emit("settings:voice-isolation-changed", { enabled }).catch(() => {});
    } catch {
      // In browser preview
    }
  },

  setWakeWordEnabled: async (enabled: boolean) => {
    localStorage.setItem(STORAGE_KEY_WW_ENABLED, String(enabled));
    set({ wakeWordEnabled: enabled });
    const { wakeWordPhrase, wakeWordSensitivity } = get();
    await syncWakeWordToRust(enabled, wakeWordPhrase, wakeWordSensitivity);
  },

  setWakeWordPhrase: async (phrase: WakeWordPhrase) => {
    localStorage.setItem(STORAGE_KEY_WW_PHRASE, phrase);
    set({ wakeWordPhrase: phrase });
    const { wakeWordEnabled, wakeWordSensitivity } = get();
    await syncWakeWordToRust(wakeWordEnabled, phrase, wakeWordSensitivity);
  },

  setWakeWordSensitivity: async (sensitivity: number) => {
    localStorage.setItem(STORAGE_KEY_WW_SENSITIVITY, String(sensitivity));
    set({ wakeWordSensitivity: sensitivity });
    const { wakeWordEnabled, wakeWordPhrase } = get();
    await syncWakeWordToRust(wakeWordEnabled, wakeWordPhrase, sensitivity);
  },

  refreshEnrollment: async () => {
    try {
      const info = await invoke<EnrollmentInfo>("get_wake_word_enrollment");
      console.log("[SettingsStore] Loaded voice enrollment info:", info);
      set({ enrollmentInfo: info });
    } catch (err) {
      console.warn("[SettingsStore] Failed to fetch enrollment status:", err);
    }
  },

  resetEnrollment: async (phrase: string) => {
    try {
      await invoke("reset_wake_word_enrollment", { phrase });
      await get().refreshEnrollment();
      console.log("[SettingsStore] Reset voice profile for:", phrase);
    } catch (err) {
      console.error("[SettingsStore] Failed to reset voice profile:", err);
    }
  },

  refreshDevices: async () => {
    const devices = await getAudioInputDevices();
    const currentSelected = get().selectedDeviceId;

    const deviceStillExists =
      currentSelected === "default" ||
      devices.some((d) => d.deviceId === currentSelected);

    if (!deviceStillExists) {
      localStorage.setItem(STORAGE_KEY_MIC, "default");
      set({ availableDevices: devices, selectedDeviceId: "default" });
      try {
        emit("settings:mic-changed", { deviceId: "default" }).catch(() => {});
      } catch {
        // In browser preview
      }
    } else {
      set({ availableDevices: devices });
    }
  },

  initDeviceListener: () => {
    startGlobalDeviceMonitoring();
    return () => {};
  },
}));

// Automatically initialize monitoring on store load in all webview processes
if (typeof window !== "undefined") {
  startGlobalDeviceMonitoring();
}
