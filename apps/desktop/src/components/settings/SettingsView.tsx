import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { check } from "@tauri-apps/plugin-updater";
import { ModelInfo, WhisperModelId } from "@voiceflow/contracts";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ClipboardCopy,
  Compass,
  Cpu,
  Download,
  ExternalLink,
  Globe,
  HardDrive,
  Keyboard,
  Languages,
  Mic,
  Power,
  Radio,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Square,
  Timer,
  Trash2,
  Zap,
} from "lucide-react";
import { useAudio } from "../../hooks/useAudio";
import { trackMicrophoneSettingsOpened, trackSettingsChanged } from "../../lib/telemetry";
import { useSettingsStore, WakeWordPhrase } from "../../stores/settingsStore";
import {
  getDefaultShortcutString,
  getShortcutDisplay,
  isMac,
  keyboardEventToShortcutString,
} from "../../utils/platform";
import VoiceCalibrationModal from "./VoiceCalibrationModal";

export type SettingsSection =
  | "speech"
  | "audio"
  | "wake-word"
  | "engines"
  | "system"
  | "hardware";

interface Props {
  initialSection?: SettingsSection;
  onSectionChange?: (section: SettingsSection) => void;
  autostartEnabled: boolean;
  onToggleAutostart: () => void;
  hardwareProfile?: {
    cpuModel?: string;
    engineTier?: string;
    gpuName?: string;
    statusLabel?: string;
    logicalCores?: number;
    optimalThreads?: number;
  } | null;
  models: ModelInfo[];
  downloadProgressMap: Record<string, number>;
  onDownloadModel: (modelId: WhisperModelId) => void;
  onDeleteModel: (modelId: WhisperModelId) => void;
  onSetActiveModel: (modelId: WhisperModelId) => void;
  onOpenUpdateModal?: () => void;
}

interface SwitchProps {
  checked: boolean;
  onChange: () => void;
  label: string;
}

function ToggleSwitch({ checked, onChange, label }: SwitchProps) {
  return (
    <button
      type="button"
      onClick={onChange}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5722] ${
        checked ? "bg-[#FF5722] shadow-[0_0_10px_rgba(255,87,34,0.45)]" : "bg-white/[0.14]"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform duration-150 ${
          checked ? "translate-x-4.5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

/**
 * Isolated microphone live check mounted only while testing,
 * ensuring zero idle AudioContext usage inside Settings.
 */
function ActiveMicTester({ onStop }: { onStop: () => void }) {
  const { isRecording, volume, isSilent, error, startRecording, stopRecording } = useAudio();

  useEffect(() => {
    startRecording().catch(() => {});
    return () => {
      stopRecording();
    };
  }, [startRecording, stopRecording]);

  const segments = 20;
  const litCount = Math.round(volume * segments);
  const volumePercent = Math.round(volume * 100);

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#141414] p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              error ? "bg-red-400" : isRecording ? "bg-[#FF5722] animate-pulse" : "bg-slate-500"
            }`}
          />
          <span className="text-xs font-medium text-white">
            {error
              ? "Microphone unavailable"
              : isRecording
              ? "Listening — speak a few words"
              : "Initializing microphone…"}
          </span>
        </div>

        <button
          type="button"
          onClick={onStop}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.05] hover:bg-white/[0.1] px-2.5 py-1 text-xs font-medium text-slate-200 transition cursor-pointer"
        >
          <Square className="h-3 w-3 fill-current text-[#FF5722]" />
          <span>Stop test</span>
        </button>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              trackMicrophoneSettingsOpened({ source: "main_window" });
              invoke("open_microphone_settings").catch(() => {});
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF5722] hover:bg-[#E64A19] px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open system settings</span>
          </button>
        </div>
      ) : (
        <>
          <div className="flex h-3 w-full gap-1 rounded-md bg-[#0E1015] p-1 border border-white/[0.05]">
            {Array.from({ length: segments }).map((_, i) => {
              const isLit = isRecording && i < litCount;
              const tone = !isLit
                ? "bg-white/[0.05]"
                : i >= 17
                ? "bg-red-400"
                : i >= 13
                ? "bg-amber-400"
                : "bg-[#10B981]";
              return <div key={i} className={`flex-1 rounded-[1px] transition-colors duration-75 ${tone}`} />;
            })}
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span className={isSilent ? "text-amber-400" : "text-emerald-400"}>
              {isSilent
                ? "No sound detected — check your physical mute key or selected input"
                : "Clear audio signal detected"}
            </span>
            <span className="font-mono text-slate-400 tabular-nums">{volumePercent}%</span>
          </div>
        </>
      )}
    </div>
  );
}

const TRANSLATION_TIERS: Array<{
  id: WhisperModelId;
  tierLabel: string;
  summary: string;
}> = [
  { id: "base", tierLabel: "Fast", summary: "Quick everyday translation (~140 MB)" },
  { id: "small", tierLabel: "Balanced", summary: "Better phrasing in noisy rooms (~460 MB)" },
  { id: "medium", tierLabel: "Accurate", summary: "Highest clarity for complex speech (~1.5 GB)" },
];

export default function SettingsView({
  initialSection = "speech",
  onSectionChange,
  autostartEnabled,
  onToggleAutostart,
  hardwareProfile,
  models,
  downloadProgressMap,
  onDownloadModel,
  onDeleteModel,
  onSetActiveModel,
  onOpenUpdateModal,
}: Props) {
  const {
    telemetryEnabled,
    setTelemetryEnabled,
    selectedDeviceId,
    setSelectedDeviceId,
    availableDevices,
    refreshDevices,
    wakeWordEnabled,
    wakeWordPhrase,
    wakeWordSensitivity,
    enrollmentInfo,
    voiceActionsEnabled,
    translateToEnglish,
    englishEnginePreference,
    globalShortcut,
    autoSubmitDelayMs,
    autoPasteEnabled,
    setVoiceActionsEnabled,
    setTranslateToEnglish,
    setEnglishEnginePreference,
    setGlobalShortcut,
    setAutoSubmitDelayMs,
    setAutoPasteEnabled,
    setWakeWordEnabled,
    setWakeWordPhrase,
    setWakeWordSensitivity,
    refreshEnrollment,
    resetEnrollment,
  } = useSettingsStore();

  const [activeSection, setActiveSection] = useState<SettingsSection>(initialSection);
  const [isTestingMic, setIsTestingMic] = useState(false);
  const [isCalibrateOpen, setIsCalibrateOpen] = useState(false);
  const [showAdvancedModels, setShowAdvancedModels] = useState(false);
  const [isRecordingShortcut, setIsRecordingShortcut] = useState(false);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [shortcutSavedFeedback, setShortcutSavedFeedback] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<
    "idle" | "checking" | "up-to-date" | "available" | "error"
  >("idle");
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    refreshDevices();
    refreshEnrollment();
  }, [refreshDevices, refreshEnrollment]);

  useEffect(() => {
    if (activeSection !== "audio" && isTestingMic) {
      setIsTestingMic(false);
    }
    if (activeSection !== "system" && isRecordingShortcut) {
      setIsRecordingShortcut(false);
    }
  }, [activeSection, isTestingMic, isRecordingShortcut]);

  useEffect(() => {
    if (!isRecordingShortcut) {
      return;
    }

    invoke("set_shortcut_recording_paused", { paused: true }).catch(() => {});

    const onKeyDown = async (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        setIsRecordingShortcut(false);
        setShortcutError(null);
        return;
      }

      const parsed = keyboardEventToShortcutString(e);
      if (!parsed) {
        return;
      }

      if (!parsed.ok) {
        setShortcutError(parsed.error);
        return;
      }

      try {
        await setGlobalShortcut(parsed.shortcut);
        setShortcutError(null);
        setIsRecordingShortcut(false);
        setShortcutSavedFeedback(true);
        trackSettingsChanged("globalShortcut", parsed.shortcut);
        setTimeout(() => setShortcutSavedFeedback(false), 2500);
      } catch (err) {
        setShortcutError(
          err instanceof Error ? err.message : String(err || "Shortcut could not be registered.")
        );
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      invoke("set_shortcut_recording_paused", { paused: false }).catch(() => {});
    };
  }, [isRecordingShortcut, setGlobalShortcut]);

  function selectSection(section: SettingsSection) {
    setActiveSection(section);
    onSectionChange?.(section);
  }

  const handleCheckForUpdates = async () => {
    if (updateStatus === "checking") return;
    setUpdateStatus("checking");

    try {
      const update = await check();
      if (update?.available) {
        setAvailableVersion(update.version || "New version");
        setUpdateStatus("available");
      } else {
        setUpdateStatus("up-to-date");
        setTimeout(() => setUpdateStatus("idle"), 3500);
      }
    } catch (err) {
      console.warn("[Updater] Manual check error:", err);
      setUpdateStatus("error");
      setTimeout(() => setUpdateStatus("idle"), 3500);
    }
  };

  const cpuName =
    hardwareProfile?.cpuModel?.replace(/\(R\)|\(TM\)/gi, "").trim() || "12th Gen Intel Core i5";

  const accelerationLabel = isMac()
    ? "Apple Silicon Metal"
    : hardwareProfile?.engineTier === "gpu-cuda"
    ? `${hardwareProfile?.gpuName || "NVIDIA CUDA"}`
    : "CPU AVX2 Vector";

  const threadCount = hardwareProfile?.optimalThreads || 8;
  const coreCount = hardwareProfile?.logicalCores || threadCount;
  const shortcut = getShortcutDisplay(globalShortcut);
  const defaultShortcut = getDefaultShortcutString();

  const installedStorageMb = models
    .filter((m) => m.installed)
    .reduce((sum, m) => sum + m.sizeMb, 0);

  const moonshineModel = models.find((m) => m.id === "moonshine-small-streaming");
  const activeWhisperModel =
    models.find((m) => m.active && m.id !== "moonshine-small-streaming" && m.installed) ||
    models.find((m) => m.id !== "moonshine-small-streaming" && m.installed);
  const activeMultilingualModel =
    models.find((m) => m.active && m.languages === "multilingual" && m.installed) ||
    models.find((m) => m.languages === "multilingual" && m.installed);

  const sections: Array<{
    id: SettingsSection;
    label: string;
    icon: typeof Languages;
    badge?: "listening" | "update";
  }> = [
    { id: "speech", label: "Speech & Engine", icon: Languages },
    { id: "audio", label: "Audio & Mic", icon: Mic },
    {
      id: "wake-word",
      label: "Wake Word",
      icon: Radio,
      badge: wakeWordEnabled ? "listening" : undefined,
    },
    { id: "engines", label: "Engines & Storage", icon: HardDrive },
    { id: "system", label: "System & Shortcut", icon: Sliders },
    {
      id: "hardware",
      label: "Hardware & Updates",
      icon: Cpu,
      badge: updateStatus === "available" ? "update" : undefined,
    },
  ];

  const isPhraseEnrolled =
    wakeWordPhrase === "hey_flow" ? enrollmentInfo.hasHeyFlow : enrollmentInfo.hasHeyVoiceflow;

  const pauseSecondsLabel = (autoSubmitDelayMs / 1000).toFixed(1);
  const pauseSpeedHint =
    autoSubmitDelayMs <= 1500
      ? "Snappy"
      : autoSubmitDelayMs >= 2800
      ? "Patient"
      : "Balanced";

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:flex-row md:gap-8 select-none pb-8">
      {/* Left Navigation Rail */}
      <aside className="flex w-full shrink-0 flex-col justify-between md:w-56 md:border-r md:border-white/[0.06] md:pr-6">
        <div className="flex flex-col gap-1">
          <div className="px-3 pb-2">
            <h1 className="text-base font-semibold tracking-tight text-white">Settings</h1>
            <p className="text-xs text-slate-400">Dictation, audio, and system setup</p>
          </div>

          <nav className="flex flex-row gap-1 overflow-x-auto md:flex-col" aria-label="Settings categories">
            {sections.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSection(item.id)}
                  className={`flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#FF5722] ${
                    isActive
                      ? "bg-white/[0.08] text-white font-semibold"
                      : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${isActive ? "text-[#FF5722]" : "text-slate-500"}`} />
                    <span>{item.label}</span>
                  </span>

                  {item.badge === "listening" && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-medium text-emerald-400"
                      title="Wake word is actively listening"
                    >
                      On
                    </span>
                  )}
                  {item.badge === "update" && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF5722]" title="Update ready" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Quiet Version & Storage Summary */}
        <div className="hidden md:flex flex-col gap-1 border-t border-white/[0.06] px-3 pt-4 mt-8 text-[11px] text-slate-500">
          <span className="font-mono text-slate-400">VoiceFlow v0.4.0</span>
          <span>
            {installedStorageMb >= 1000
              ? `${(installedStorageMb / 1000).toFixed(1)} GB models on disk`
              : `${installedStorageMb} MB models on disk`}
          </span>
        </div>
      </aside>

      {/* Right Focused Content Workspace */}
      <div className="flex-1 min-w-0 max-w-3xl">
        {activeSection === "speech" && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-white/[0.08] pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-white">Speech & Engine</h2>
              <p className="mt-1 text-xs text-slate-400">
                Choose how VoiceFlow transcribes English, translates regional speech, and pastes output.
              </p>
            </div>

            {/* Dual-Engine Selector */}
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-white">Dictation mode</span>
                <span className="text-[11px] text-slate-400">Syncs instantly with overlay</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTranslateToEnglish(false)}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5722] ${
                    !translateToEnglish
                      ? "border-[#FF5722]/70 bg-[#FF5722]/[0.09]"
                      : "border-white/[0.08] bg-[#181818] hover:border-white/[0.16]"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      <Zap className="h-3 w-3 text-[#FF5722]" />
                      EN
                    </span>
                    <span
                      className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        !translateToEnglish ? "border-[#FF5722]" : "border-white/25"
                      }`}
                    >
                      {!translateToEnglish && <span className="h-2 w-2 rounded-full bg-[#FF5722]" />}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-white">Direct English</div>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                      {englishEnginePreference === "whisper"
                        ? `Uses your selected Whisper model (${activeWhisperModel?.name || "Base"}) for English dictation.`
                        : "Streams words in real time with Moonshine v2 for instant English typing."}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTranslateToEnglish(true)}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5722] ${
                    translateToEnglish
                      ? "border-[#FF5722]/70 bg-[#FF5722]/[0.09]"
                      : "border-white/[0.08] bg-[#181818] hover:border-white/[0.16]"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      <Globe className="h-3 w-3 text-[#FF5722]" />
                      TR→EN
                    </span>
                    <span
                      className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        translateToEnglish ? "border-[#FF5722]" : "border-white/25"
                      }`}
                    >
                      {translateToEnglish && <span className="h-2 w-2 rounded-full bg-[#FF5722]" />}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-white">Translate to English</div>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                      Speak Hindi, Telugu, Tamil, Marathi, or Spanish — automatically outputs fluent English.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Cohesive Behavior Control Group */}
            <div className="rounded-xl border border-white/[0.08] bg-[#181818] divide-y divide-white/[0.06]">
              {/* Auto-Submit Pause Delay */}
              <div className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Timer className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-sm font-medium text-white">Auto-submit pause delay</div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        How long VoiceFlow waits after you stop speaking before finalizing your text.
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-slate-200 tabular-nums shrink-0">
                    {pauseSecondsLabel}s ({pauseSpeedHint})
                  </span>
                </div>

                <div className="pl-7 flex flex-col gap-1.5">
                  <input
                    type="range"
                    min="1000"
                    max="3500"
                    step="200"
                    value={autoSubmitDelayMs}
                    onChange={(e) => setAutoSubmitDelayMs(Number(e.target.value))}
                    className="w-full h-1.5 bg-white/[0.12] rounded-lg appearance-none cursor-pointer accent-[#FF5722]"
                    aria-label="Auto-submit pause delay"
                  />
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>1.0s (Fast submit)</span>
                    <span>2.2s (Default)</span>
                    <span>3.5s (Long thinking pauses)</span>
                  </div>
                </div>
              </div>

              {/* Auto-Paste Output Behavior */}
              <div className="flex items-start justify-between gap-4 p-4">
                <div className="flex items-start gap-3">
                  <ClipboardCopy className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-white">Auto-paste at cursor</div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {autoPasteEnabled
                        ? "Automatically types finished dictation into your active app. Turn off to only copy to clipboard."
                        : "Copy-only mode: transcripts copy to your clipboard and save to History without pasting."}
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={autoPasteEnabled}
                  onChange={() => setAutoPasteEnabled(!autoPasteEnabled)}
                  label="Toggle auto-paste at cursor"
                />
              </div>

              {/* Smart Voice Actions */}
              <div className="flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Compass className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-sm font-medium text-white">Smart Voice Actions</div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Run commands directly instead of pasting text when starting with open, launch, or search.
                      </p>
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={voiceActionsEnabled}
                    onChange={() => setVoiceActionsEnabled(!voiceActionsEnabled)}
                    label="Toggle Smart Voice Actions"
                  />
                </div>

                {voiceActionsEnabled && (
                  <div className="pl-7 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500 mr-1">Try saying:</span>
                    {["Open VS Code", "Open github dot com", "Search YouTube for lo-fi"].map((sample) => (
                      <span
                        key={sample}
                        className="rounded-md border border-white/[0.08] bg-[#141414] px-2 py-0.5 text-slate-300"
                      >
                        &ldquo;{sample}&rdquo;
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeSection === "audio" && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-white/[0.08] pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-white">Audio & Microphone</h2>
              <p className="mt-1 text-xs text-slate-400">
                Select your input device and verify your voice signal reaches the engine cleanly.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#1D1D20] divide-y divide-white/[0.06]">
              <div className="flex flex-col gap-2.5 p-4">
                <div className="flex items-center justify-between">
                  <label htmlFor="settings-mic-select" className="text-sm font-medium text-white">
                    Active microphone
                  </label>
                  <button
                    type="button"
                    onClick={() => refreshDevices()}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Refresh devices</span>
                  </button>
                </div>

                <div className="relative">
                  <select
                    id="settings-mic-select"
                    value={selectedDeviceId}
                    onChange={(e) => {
                      setSelectedDeviceId(e.target.value);
                      trackSettingsChanged("microphone_device", e.target.value);
                    }}
                    className="w-full appearance-none rounded-xl border border-white/[0.1] bg-[#131315] px-3.5 py-2.5 pr-9 text-xs text-slate-100 outline-none transition focus:border-[#FF5722] cursor-pointer"
                  >
                    <option value="default">Default System Microphone</option>
                    {availableDevices
                      .filter((device) => device.deviceId !== "default")
                      .map((device) => (
                        <option key={device.deviceId} value={device.deviceId}>
                          {device.label || `Microphone (${device.deviceId.slice(0, 8)})`}
                        </option>
                      ))}
                  </select>
                  <Sliders className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                </div>
              </div>

              <div className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-white">Microphone check</div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Run a quick live level check to make sure your selected mic is unmuted.
                    </p>
                  </div>

                  {!isTestingMic && (
                    <button
                      type="button"
                      onClick={() => setIsTestingMic(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF5722] hover:bg-[#E64A19] px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer active:scale-95 shrink-0"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      <span>Test microphone</span>
                    </button>
                  )}
                </div>

                {isTestingMic && <ActiveMicTester onStop={() => setIsTestingMic(false)} />}
              </div>

              {!isMac() && (
                <div className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <div className="text-sm font-medium text-white">Windows microphone permissions</div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      If Windows blocks desktop apps from recording audio, enable access in system privacy settings.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      trackMicrophoneSettingsOpened({ source: "main_window" });
                      invoke("open_microphone_settings").catch(() => {});
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#131315] hover:bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-slate-200 transition cursor-pointer shrink-0"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    <span>Open privacy settings</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {activeSection === "wake-word" && (
          <div className="flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-semibold tracking-tight text-white">Wake Word</h2>
                  <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                    Beta
                  </span>
                  {wakeWordEnabled && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Listening offline
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  Awaken VoiceFlow hands-free without touching the keyboard using offline acoustic matching.
                </p>
              </div>

              <ToggleSwitch
                checked={wakeWordEnabled}
                onChange={() => setWakeWordEnabled(!wakeWordEnabled)}
                label="Toggle hands-free wake word"
              />
            </div>

            {wakeWordEnabled ? (
              <div className="flex flex-col gap-6">
                {/* Trigger Phrase */}
                <div className="flex flex-col gap-2.5">
                  <span className="text-sm font-medium text-white">Trigger phrase</span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "hey_voiceflow" as WakeWordPhrase, label: "Hey VoiceFlow" },
                      { id: "hey_flow" as WakeWordPhrase, label: "Hey Flow" },
                      { id: "both" as WakeWordPhrase, label: "Both" },
                    ].map((item) => {
                      const selected = wakeWordPhrase === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setWakeWordPhrase(item.id)}
                          className={`rounded-xl border py-2.5 px-3 text-xs font-medium transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5722] ${
                            selected
                              ? "border-[#FF5722]/70 bg-[#FF5722]/15 text-white font-semibold"
                              : "border-white/[0.08] bg-[#181818] text-slate-300 hover:border-white/[0.16] hover:text-white"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="h-px bg-white/[0.06]" />

                {/* Detection Sensitivity */}
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-white">Detection sensitivity</span>
                    <span className="font-mono text-xs text-slate-300">
                      {wakeWordSensitivity <= 0.35
                        ? "Strict (quiet room)"
                        : wakeWordSensitivity >= 0.7
                        ? "Sensitive (distant mic)"
                        : "Balanced"}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="0.9"
                    step="0.05"
                    value={wakeWordSensitivity}
                    onChange={(e) => setWakeWordSensitivity(parseFloat(e.target.value))}
                    className="w-full h-1.5 bg-white/[0.12] rounded-lg appearance-none cursor-pointer accent-[#FF5722]"
                  />
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Fewer false triggers</span>
                    <span>Easier pickup</span>
                  </div>
                </div>

                <div className="h-px bg-white/[0.06]" />

                {/* Voice Match Profile */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-white">Voice match profile</div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Calibrate 3 quick samples so the detector locks onto your voice.
                      </p>
                    </div>
                    {isPhraseEnrolled ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Personalized
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-amber-400">Generic profile</span>
                    )}
                  </div>

                  {isPhraseEnrolled ? (
                    <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07] p-3.5">
                      <div className="text-xs text-emerald-200">
                        Voice enrolled and calibrated for faster, more accurate wake detection.
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-4">
                        <button
                          type="button"
                          onClick={() => setIsCalibrateOpen(true)}
                          className="rounded-lg border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
                        >
                          Retrain
                        </button>
                        <button
                          type="button"
                          onClick={() => resetEnrollment(wakeWordPhrase)}
                          className="rounded-lg bg-red-500/15 hover:bg-red-500/25 px-3 py-1.5 text-xs font-medium text-red-300 transition cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#FF5722]/30 bg-[#FF5722]/[0.08] p-4">
                      <div className="flex items-start gap-2.5">
                        <Sparkles className="h-4 w-4 text-[#FF5722] shrink-0 mt-0.5" />
                        <div className="text-xs text-slate-200 leading-relaxed">
                          Do 3 quick spoken samples so VoiceFlow learns your voice and cuts down false triggers.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsCalibrateOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF5722] hover:bg-[#E64A19] px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer shrink-0 active:scale-95"
                      >
                        <Mic className="h-3.5 w-3.5" />
                        <span>Train my voice</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-white/[0.06] bg-[#141414] p-4 text-xs text-slate-400">
                Wake word listening is currently off. Turn it on above to choose a trigger phrase, tune sensitivity, or train your personal voice profile.
              </div>
            )}
          </div>
        )}

        {activeSection === "engines" && (
          <div className="flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-white">Engines & Storage</h2>
                <p className="mt-1 text-xs text-slate-400">
                  VoiceFlow automatically picks the right engine per mode. Manage downloaded weights here.
                </p>
              </div>
              <span className="rounded-lg border border-white/[0.08] bg-[#141414] px-3 py-1.5 font-mono text-xs text-slate-300 shrink-0">
                {installedStorageMb >= 1000
                  ? `${(installedStorageMb / 1000).toFixed(1)} GB used`
                  : `${installedStorageMb} MB used`}
              </span>
            </div>

            {/* English Dictation Engine Mode */}
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-sm font-medium text-white">English dictation engine (EN mode)</span>
                <span className="text-[11px] text-slate-400">
                  Active:{" "}
                  <span className="text-slate-200 font-medium">
                    {englishEnginePreference === "whisper"
                      ? `Whisper (${activeWhisperModel?.name || "Base"})`
                      : moonshineModel?.installed
                      ? "Moonshine v2 Streaming"
                      : `Whisper fallback (${activeWhisperModel?.name || "Base"})`}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEnglishEnginePreference("auto");
                    trackSettingsChanged("english_engine_preference", "auto");
                  }}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5722] ${
                    englishEnginePreference === "auto"
                      ? "border-[#FF5722]/70 bg-[#FF5722]/[0.09]"
                      : "border-white/[0.08] bg-[#181818] hover:border-white/[0.16]"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      <Zap className="h-3 w-3 text-[#FF5722]" />
                      Auto (Default)
                    </span>
                    <span
                      className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        englishEnginePreference === "auto" ? "border-[#FF5722]" : "border-white/25"
                      }`}
                    >
                      {englishEnginePreference === "auto" && (
                        <span className="h-2 w-2 rounded-full bg-[#FF5722]" />
                      )}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-white">Moonshine v2 Streaming</div>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                      Streams live words in English mode (135 MB) and switches to Whisper automatically for translation.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEnglishEnginePreference("whisper");
                    trackSettingsChanged("english_engine_preference", "whisper");
                  }}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5722] ${
                    englishEnginePreference === "whisper"
                      ? "border-[#FF5722]/70 bg-[#FF5722]/[0.09]"
                      : "border-white/[0.08] bg-[#181818] hover:border-white/[0.16]"
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                      <Globe className="h-3 w-3 text-slate-300" />
                      Whisper Only
                    </span>
                    <span
                      className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                        englishEnginePreference === "whisper" ? "border-[#FF5722]" : "border-white/25"
                      }`}
                    >
                      {englishEnginePreference === "whisper" && (
                        <span className="h-2 w-2 rounded-full bg-[#FF5722]" />
                      )}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-white">Force Whisper for English</div>
                    <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                      Always transcribe with your active Whisper model ({activeWhisperModel?.name || "Base"}) even in EN mode.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Primary English Streaming Engine */}
            <div className="rounded-xl border border-white/[0.08] bg-[#181818] p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FF5722]/15 text-[#FF5722] border border-[#FF5722]/25">
                  <Zap className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">English Engine — Moonshine v2</span>
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                      EN Mode
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Real-time streaming model for English dictation (135 MB).
                  </p>
                </div>
              </div>

              {englishEnginePreference === "whisper" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 text-xs font-medium text-slate-300 shrink-0">
                  Bypassed (Whisper active)
                </span>
              ) : moonshineModel?.installed ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400 shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Ready
                </span>
              ) : (
                <span className="text-xs text-slate-400 shrink-0">Falls back to Whisper</span>
              )}
            </div>

            {/* Translation Quality Tiers (Whisper Multilingual) */}
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-white">
                  {englishEnginePreference === "whisper"
                    ? "Whisper model tiers (EN & TR→EN)"
                    : "Translation engine quality (TR→EN)"}
                </span>
                <span className="text-[11px] text-slate-400">
                  Active:{" "}
                  <span className="text-slate-200 font-medium">
                    {(englishEnginePreference === "whisper"
                      ? activeWhisperModel?.name
                      : activeMultilingualModel?.name) || "Base"}
                  </span>
                </span>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#181818] divide-y divide-white/[0.06]">
                {TRANSLATION_TIERS.map((tier) => {
                  const model = models.find((m) => m.id === tier.id);
                  const progress = downloadProgressMap[tier.id];
                  const isDownloading = typeof progress === "number";
                  const isSelected = activeMultilingualModel?.id === tier.id;

                  return (
                    <div
                      key={tier.id}
                      className="flex items-center justify-between gap-4 px-4 py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-white">
                            {tier.tierLabel} ({model?.name || tier.id})
                          </span>
                          {isSelected && (
                            <span className="rounded bg-[#FF5722]/15 border border-[#FF5722]/30 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#FF7A50]">
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{tier.summary}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isDownloading ? (
                          <div className="flex items-center gap-2 w-28">
                            <div className="h-1.5 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                              <div
                                className="h-full bg-[#FF5722] transition-all duration-150"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                            <span className="font-mono text-[11px] text-[#FF7A50] tabular-nums">
                              {progress}%
                            </span>
                          </div>
                        ) : model?.installed ? (
                          <>
                            {!isSelected && (
                              <button
                                type="button"
                                onClick={() => onSetActiveModel(tier.id)}
                                className="rounded-lg border border-white/[0.1] bg-[#141414] hover:bg-white/[0.08] px-3 py-1 text-xs font-medium text-slate-200 transition cursor-pointer"
                              >
                                Use
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteModel(tier.id)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400 transition cursor-pointer"
                              title={`Remove ${model.name} weights`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onDownloadModel(tier.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF5722]/35 bg-[#FF5722]/15 hover:bg-[#FF5722] px-3 py-1 text-xs font-medium text-[#FF7A50] hover:text-white transition cursor-pointer"
                          >
                            <Download className="h-3 w-3" />
                            <span>Install</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Collapsible Power-User Catalog */}
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setShowAdvancedModels(!showAdvancedModels)}
                className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#141414] px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white transition cursor-pointer"
              >
                <span>Advanced: manage all Whisper weights ({models.length} total)</span>
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 transition-transform ${
                    showAdvancedModels ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showAdvancedModels && (
                <div className="rounded-xl border border-white/[0.08] bg-[#181818] divide-y divide-white/[0.05] overflow-hidden">
                  {models
                    .filter((m) => m.id !== "moonshine-small-streaming")
                    .map((model) => {
                      const progress = downloadProgressMap[model.id];
                      const isDownloading = typeof progress === "number";

                      return (
                        <div
                          key={model.id}
                          className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-medium text-slate-200 truncate">{model.name}</span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {model.sizeMb >= 1000
                                ? `${(model.sizeMb / 1000).toFixed(1)} GB`
                                : `${model.sizeMb} MB`}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {model.languages === "english-only" ? "English" : "Multilingual"}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isDownloading ? (
                              <span className="font-mono text-[11px] text-[#FF7A50] tabular-nums">
                                {progress}%
                              </span>
                            ) : model.installed ? (
                              <>
                                {model.active ? (
                                  <span className="text-[11px] font-medium text-emerald-400">
                                    Active
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onSetActiveModel(model.id)}
                                    className="rounded border border-white/[0.1] bg-[#141414] px-2.5 py-0.5 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                                  >
                                    Use
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onDeleteModel(model.id)}
                                  className="rounded p-1 text-slate-500 hover:bg-red-500/10 hover:text-red-400 cursor-pointer"
                                  title="Delete weights"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onDownloadModel(model.id)}
                                className="rounded border border-white/[0.1] bg-[#141414] px-2.5 py-0.5 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                              >
                                Install
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeSection === "system" && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-white/[0.08] pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-white">System & Shortcut</h2>
              <p className="mt-1 text-xs text-slate-400">
                Manage startup behavior, privacy metrics, and your global voice typing hotkey.
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#1D1D20] divide-y divide-white/[0.06]">
              {/* Start on Boot */}
              <div className="flex items-start justify-between gap-4 p-4">
                <div className="flex items-start gap-3">
                  <Power className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-white">
                      {isMac() ? "Launch at Login" : "Start with Windows"}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Launch VoiceFlow minimized in the system tray when you sign in.
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={autostartEnabled}
                  onChange={onToggleAutostart}
                  label="Toggle start on boot"
                />
              </div>

              {/* Anonymous Telemetry */}
              <div className="flex items-start justify-between gap-4 p-4">
                <div className="flex items-start gap-3">
                  <Activity className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-medium text-white">Anonymous telemetry</div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Share anonymous latency and crash metrics. Audio and dictated text never leave your computer.
                    </p>
                  </div>
                </div>
                <ToggleSwitch
                  checked={telemetryEnabled}
                  onChange={() => {
                    const updated = !telemetryEnabled;
                    setTelemetryEnabled(updated);
                    trackSettingsChanged("telemetry_enabled", updated);
                  }}
                  label="Toggle anonymous telemetry"
                />
              </div>

              {/* Global Hotkey */}
              <div className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Keyboard className="h-4 w-4 text-[#FF5722] shrink-0" />
                    <div>
                      <div className="text-sm font-medium text-white">Global dictation shortcut</div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Tap to toggle hands-free recording, or hold and release for push-to-talk.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <div className="flex items-center gap-1">
                      {shortcut.parts.map((part, idx) => (
                        <span key={`${part}-${idx}`} className="inline-flex items-center gap-1">
                          {idx > 0 && <span className="text-xs text-slate-500 font-bold">+</span>}
                          <kbd className="vf-keycap">{part}</kbd>
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShortcutError(null);
                        setShortcutSavedFeedback(false);
                        setIsRecordingShortcut((prev) => !prev);
                      }}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        isRecordingShortcut
                          ? "border-[#FF5722]/60 bg-[#FF5722]/15 text-[#FF7A50]"
                          : "border-white/[0.1] bg-[#141414] hover:bg-white/[0.08] text-slate-200"
                      }`}
                    >
                      {isRecordingShortcut ? "Cancel (Esc)" : "Change"}
                    </button>

                    {globalShortcut !== defaultShortcut && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            setIsRecordingShortcut(false);
                            setShortcutError(null);
                            await setGlobalShortcut(defaultShortcut);
                            setShortcutSavedFeedback(true);
                            trackSettingsChanged("globalShortcut", defaultShortcut);
                            setTimeout(() => setShortcutSavedFeedback(false), 2500);
                          } catch (err) {
                            setShortcutError(
                              err instanceof Error ? err.message : String(err || "Could not reset shortcut.")
                            );
                          }
                        }}
                        title={`Reset to default (${defaultShortcut})`}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#141414] hover:bg-white/[0.08] px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 transition cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                {isRecordingShortcut && (
                  <div className="ml-7 rounded-lg border border-[#FF5722]/40 bg-[#FF5722]/[0.08] px-3 py-2 text-xs text-[#FF8A65] flex items-center justify-between gap-2">
                    <span>
                      Press your new key combination (e.g.{" "}
                      <span className="font-mono text-white">
                        {isMac() ? "Option+Space or Ctrl+Shift+D" : "Ctrl+Space, Alt+Space, or F9"}
                      </span>
                      )…
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-slate-300">
                      Listening
                    </span>
                  </div>
                )}

                {shortcutError && (
                  <div className="ml-7 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-2">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" />
                    <span>{shortcutError}</span>
                  </div>
                )}

                {shortcutSavedFeedback && !shortcutError && (
                  <div className="ml-7 inline-flex items-center gap-1.5 text-xs text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Global shortcut updated across desktop & system tray.</span>
                  </div>
                )}

                <p className="pl-7 text-xs text-slate-400 leading-relaxed">{shortcut.description}</p>
              </div>
            </div>
          </div>
        )}

        {activeSection === "hardware" && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-white/[0.08] pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-white">Hardware & Updates</h2>
              <p className="mt-1 text-xs text-slate-400">
                Detected local compute profile and application version management.
              </p>
            </div>

            {/* Hardware Diagnostic Console */}
            <div className="rounded-xl border border-white/[0.08] bg-[#141414] overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3 text-xs">
                <span className="flex items-center gap-2 text-slate-400">
                  <Cpu className="h-3.5 w-3.5 text-slate-500" />
                  Processor
                </span>
                <span className="font-mono text-slate-100 truncate max-w-[320px]" title={cpuName}>
                  {cpuName}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3 text-xs">
                <span className="flex items-center gap-2 text-slate-400">
                  <Zap className="h-3.5 w-3.5 text-[#FF5722]" />
                  Acceleration
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {accelerationLabel}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3 text-xs">
                <span className="flex items-center gap-2 text-slate-400">
                  <Sliders className="h-3.5 w-3.5 text-slate-500" />
                  Worker threads
                </span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {threadCount} threads ({coreCount} logical cores)
                </span>
              </div>

              <div className="flex items-center justify-between px-4 py-3 text-xs">
                <span className="flex items-center gap-2 text-slate-400">
                  <Languages className="h-3.5 w-3.5 text-slate-500" />
                  Routing engines
                </span>
                <span className="font-mono text-slate-200">
                  {englishEnginePreference === "whisper"
                    ? `Whisper only (${activeWhisperModel?.name || "Base"})`
                    : "Moonshine v2 (EN) / Whisper (TR→EN)"}
                </span>
              </div>
            </div>

            <div className="h-px bg-white/[0.06]" />

            {/* Software Updates */}
            <div className="rounded-xl border border-white/[0.08] bg-[#1D1D20] p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-white">VoiceFlow Desktop</div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Installed version <span className="font-mono text-slate-300">v0.4.0</span>
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                {updateStatus === "idle" && (
                  <button
                    type="button"
                    onClick={handleCheckForUpdates}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#131315] hover:bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-slate-200 transition cursor-pointer active:scale-95"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
                    <span>Check for updates</span>
                  </button>
                )}

                {updateStatus === "checking" && (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#131315] px-3.5 py-2 text-xs text-slate-300">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#FF5722]" />
                    <span>Checking for updates…</span>
                  </div>
                )}

                {updateStatus === "up-to-date" && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>You are up to date</span>
                  </div>
                )}

                {updateStatus === "available" && (
                  <button
                    type="button"
                    onClick={() => onOpenUpdateModal?.()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF5722] hover:bg-[#E64A19] px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer active:scale-95"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Install update ({availableVersion})</span>
                  </button>
                )}

                {updateStatus === "error" && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300">
                    <AlertCircle className="h-3.5 w-3.5 text-red-400" />
                    <span>Update check unavailable</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Voice Match Training & Calibration Wizard */}
      <VoiceCalibrationModal
        isOpen={isCalibrateOpen}
        onClose={() => setIsCalibrateOpen(false)}
        phrase={wakeWordPhrase}
        onCalibrationSuccess={refreshEnrollment}
      />
    </div>
  );
}
