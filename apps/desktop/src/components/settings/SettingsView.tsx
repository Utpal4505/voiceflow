import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { check } from "@tauri-apps/plugin-updater";
import { ModelInfo, WhisperModelId } from "@voiceflow/contracts";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ClipboardCopy,
  Compass,
  Cpu,
  Download,
  ExternalLink,
  Keyboard,
  Languages,
  Mic,
  Power,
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
import {
  MediaDuckingMode,
  useSettingsStore,
  WakeWordPhrase,
} from "../../stores/settingsStore";
import { isLoopbackAudioDevice } from "../../utils/audioDevices";
import {
  getDefaultShortcutString,
  getShortcutDisplay,
  isMac,
  keyboardEventToShortcutString,
} from "../../utils/platform";
import HudPositionPreview from "./HudPositionPreview";
import VoiceCalibrationModal from "./VoiceCalibrationModal";

export type SettingsSection =
  | "speech"
  | "audio"
  | "wake-word"
  | "system"
  | "hardware";

interface Props {
  activeSection: SettingsSection;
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
    <div className="rounded-[8px] border border-[#2A2A30] bg-[#111113] p-4 flex flex-col gap-3">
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
          className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2A2A30] bg-white/[0.05] hover:bg-white/[0.1] px-2.5 py-1 text-xs font-medium text-slate-200 transition cursor-pointer"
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
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#FF5722] hover:bg-[#E64A19] px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open system settings</span>
          </button>
        </div>
      ) : (
        <>
          <div className="flex h-3 w-full gap-1 rounded-md bg-[#111113] p-1 border border-white/[0.05]">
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

export default function SettingsView({
  activeSection,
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
    englishEnginePreference,
    globalShortcut,
    autoSubmitDelayMs,
    autoPasteEnabled,
    overlayPosition,
    mediaDuckingMode,
    voiceIsolationEnabled,
    setVoiceActionsEnabled,
    setEnglishEnginePreference,
    setGlobalShortcut,
    setAutoSubmitDelayMs,
    setAutoPasteEnabled,
    setOverlayPosition,
    setMediaDuckingMode,
    setVoiceIsolationEnabled,
    setWakeWordEnabled,
    setWakeWordPhrase,
    setWakeWordSensitivity,
    refreshEnrollment,
    resetEnrollment,
  } = useSettingsStore();

  const [isTestingMic, setIsTestingMic] = useState(false);
  const [isCalibrateOpen, setIsCalibrateOpen] = useState(false);
  const [isRecordingShortcut, setIsRecordingShortcut] = useState(false);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [shortcutSavedFeedback, setShortcutSavedFeedback] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<
    "idle" | "checking" | "up-to-date" | "available" | "error"
  >("idle");
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);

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

  const moonshineModel = models.find((m) => m.id === "moonshine-small-streaming");
  const whisperEnglishModel = models.find((m) => m.id === "small.en-q5_1");
  const moonshineProgress = downloadProgressMap["moonshine-small-streaming"];
  const whisperProgress = downloadProgressMap["small.en-q5_1"];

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
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 select-none pb-8">
      {/* Focused Content Workspace */}
      <div className="flex-1 min-w-0">
        {activeSection === "speech" && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-[#2A2A30] pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-white">Speech & Engine</h2>
              <p className="mt-1 text-xs text-slate-400">
                Choose your local English speech engine and dictation behavior.
              </p>
            </div>

            {/* Focused Two-Engine English Selector */}
            <div className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-white">English Speech Engine</span>
                <span className="text-[11px] text-slate-400">
                  100% offline • No account required
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Engine 1: Moonshine v2 Streaming */}
                <div
                  className={`flex flex-col justify-between gap-4 rounded-[8px] border p-4 transition ${
                    englishEnginePreference === "auto"
                      ? "border-[#FF5722]/70 bg-[#FF5722]/[0.09]"
                      : "border-[#2A2A30] bg-[#1E1E22] hover:border-white/[0.16]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEnglishEnginePreference("auto");
                      onSetActiveModel("moonshine-small-streaming");
                      trackSettingsChanged("english_engine_preference", "auto");
                    }}
                    className="flex flex-col gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5722]"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                        <Zap className="h-3 w-3 text-[#FF5722]" />
                        Streaming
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
                      <div className="text-sm font-semibold text-white">Moonshine v2 (Default)</div>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        Instant word-by-word streaming with minimal CPU usage (~165 MB).
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center justify-between gap-2 border-t border-[#2A2A30] pt-3">
                    {typeof moonshineProgress === "number" ? (
                      <div className="flex items-center gap-2 w-full">
                        <div className="h-1.5 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full bg-[#FF5722] transition-all duration-150"
                            style={{ width: `${moonshineProgress}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-[#FF7A50] tabular-nums">
                          {moonshineProgress}%
                        </span>
                      </div>
                    ) : moonshineModel?.installed ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        Ready
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onDownloadModel("moonshine-small-streaming")}
                        className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#FF5722]/35 bg-[#FF5722]/15 hover:bg-[#FF5722] px-3 py-1 text-xs font-medium text-[#FF7A50] hover:text-white transition cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download (165 MB)</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Engine 2: Whisper Small English */}
                <div
                  className={`flex flex-col justify-between gap-4 rounded-[8px] border p-4 transition ${
                    englishEnginePreference === "whisper"
                      ? "border-[#FF5722]/70 bg-[#FF5722]/[0.09]"
                      : "border-[#2A2A30] bg-[#1E1E22] hover:border-white/[0.16]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEnglishEnginePreference("whisper");
                      if (whisperEnglishModel?.installed) {
                        onSetActiveModel("small.en-q5_1");
                      }
                      trackSettingsChanged("english_engine_preference", "whisper");
                    }}
                    className="flex flex-col gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5722]"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                        <Sparkles className="h-3 w-3 text-[#FF5722]" />
                        High Accuracy
                      </span>
                      <span
                        className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                          englishEnginePreference === "whisper"
                            ? "border-[#FF5722]"
                            : "border-white/25"
                        }`}
                      >
                        {englishEnginePreference === "whisper" && (
                          <span className="h-2 w-2 rounded-full bg-[#FF5722]" />
                        )}
                      </span>
                    </div>

                    <div>
                      <div className="text-sm font-semibold text-white">Whisper Small (English)</div>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                        Higher neural accuracy for heavy accents and technical terms (~185 MB).
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center justify-between gap-2 border-t border-[#2A2A30] pt-3">
                    {typeof whisperProgress === "number" ? (
                      <div className="flex items-center gap-2 w-full">
                        <div className="h-1.5 flex-1 rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full bg-[#FF5722] transition-all duration-150"
                            style={{ width: `${whisperProgress}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-[#FF7A50] tabular-nums">
                          {whisperProgress}%
                        </span>
                      </div>
                    ) : whisperEnglishModel?.installed ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          Ready
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteModel("small.en-q5_1")}
                          className="rounded-[6px] p-1.5 text-slate-500 hover:bg-red-500/10 hover:text-red-400 transition cursor-pointer"
                          title="Remove Whisper Small weights (185 MB)"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onDownloadModel("small.en-q5_1")}
                        className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#FF5722]/35 bg-[#FF5722]/15 hover:bg-[#FF5722] px-3 py-1 text-xs font-medium text-[#FF7A50] hover:text-white transition cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download (185 MB)</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Cohesive Behavior Control Group */}
            <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30]">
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
                    className="w-full h-1.5 bg-white/[0.12] rounded-[6px] appearance-none cursor-pointer accent-[#FF5722]"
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
                        Run commands directly instead of pasting text (e.g. open apps, search, or lock your screen).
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
                    {["Open VS Code", "Open github dot com", "Search YouTube for lo-fi", "Lock my screen"].map((sample) => (
                      <span
                        key={sample}
                        className="rounded-md border border-[#2A2A30] bg-[#111113] px-2 py-0.5 text-slate-300"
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
            <div className="border-b border-[#2A2A30] pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-white">Audio & Microphone</h2>
              <p className="mt-1 text-xs text-slate-400">
                Select your input device and verify your voice signal reaches the engine cleanly.
              </p>
            </div>

            <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30]">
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
                    className="w-full appearance-none rounded-[8px] border border-[#2A2A30] bg-[#111113] px-3.5 py-2.5 pr-9 text-xs text-slate-100 outline-none transition focus:border-[#FF5722] cursor-pointer"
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

                {(() => {
                  const selectedDev = availableDevices.find((d) => d.deviceId === selectedDeviceId);
                  if (selectedDev && isLoopbackAudioDevice(selectedDev.label)) {
                    return (
                      <div className="rounded-[6px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#F59E0B] flex items-center gap-2">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          &ldquo;{selectedDev.label}&rdquo; looks like a system audio loopback device and may capture laptop playback instead of your voice. Switch to a hardware microphone.
                        </span>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>

              {/* Speaker Bleed Protection (Media Ducking & Voice Isolation) */}
              <div className="flex flex-col gap-3 p-4">
                <div>
                  <div className="text-sm font-medium text-white">Speaker bleed protection</div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Prevents videos or audio playing on laptop speakers from being captured instead of your microphone.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "mute", label: "Mute media", desc: "0% while dictating" },
                      { id: "duck", label: "Lower media", desc: "Duck to 10%" },
                      { id: "off", label: "Leave unchanged", desc: "No volume change" },
                    ] as Array<{ id: MediaDuckingMode; label: string; desc: string }>
                  ).map((opt) => {
                    const active = mediaDuckingMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMediaDuckingMode(opt.id)}
                        className={`vf-instant rounded-[6px] border p-2.5 text-left cursor-pointer ${
                          active
                            ? "border-[#FF5722] bg-[#FF5722]/12 text-[#F4F4F6]"
                            : "border-[#2A2A30] bg-[#111113] text-[#A1A1AA] hover:border-[#3B3B44]"
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#F4F4F6]">{opt.label}</div>
                        <div className="mt-0.5 text-[11px] text-[#6E6E78]">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-4 pt-1">
                  <div>
                    <div className="text-xs font-medium text-[#F4F4F6]">
                      Voice isolation filter
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#6E6E78]">
                      Applies an 85 Hz high-pass filter and prevents auto-gain from boosting distant room/speaker noise.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={voiceIsolationEnabled}
                    onChange={() => setVoiceIsolationEnabled(!voiceIsolationEnabled)}
                    label="Toggle voice isolation filter"
                  />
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
                      className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#FF5722] hover:bg-[#E64A19] px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer active:scale-95 shrink-0"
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
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2A2A30] bg-[#111113] hover:bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-slate-200 transition cursor-pointer shrink-0"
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
            <div className="flex items-start justify-between gap-4 border-b border-[#2A2A30] pb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-semibold tracking-tight text-white">Wake Word</h2>
                  <span className="rounded-md border border-[#2A2A30] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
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
                          className={`rounded-[8px] border py-2.5 px-3 text-xs font-medium transition cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF5722] ${
                            selected
                              ? "border-[#FF5722]/70 bg-[#FF5722]/15 text-white font-semibold"
                              : "border-[#2A2A30] bg-[#1E1E22] text-slate-300 hover:border-white/[0.16] hover:text-white"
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
                    className="w-full h-1.5 bg-white/[0.12] rounded-[6px] appearance-none cursor-pointer accent-[#FF5722]"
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
                    <div className="flex items-center justify-between rounded-[8px] border border-emerald-500/25 bg-emerald-500/[0.07] p-3.5">
                      <div className="text-xs text-emerald-200">
                        Voice enrolled and calibrated for faster, more accurate wake detection.
                      </div>
                      <div className="flex items-center gap-2 shrink-0 ml-4">
                        <button
                          type="button"
                          onClick={() => setIsCalibrateOpen(true)}
                          className="rounded-[6px] border border-white/[0.12] bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-xs font-medium text-white transition cursor-pointer"
                        >
                          Retrain
                        </button>
                        <button
                          type="button"
                          onClick={() => resetEnrollment(wakeWordPhrase)}
                          className="rounded-[6px] bg-red-500/15 hover:bg-red-500/25 px-3 py-1.5 text-xs font-medium text-red-300 transition cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[8px] border border-[#FF5722]/30 bg-[#FF5722]/[0.08] p-4">
                      <div className="flex items-start gap-2.5">
                        <Sparkles className="h-4 w-4 text-[#FF5722] shrink-0 mt-0.5" />
                        <div className="text-xs text-slate-200 leading-relaxed">
                          Do 3 quick spoken samples so VoiceFlow learns your voice and cuts down false triggers.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsCalibrateOpen(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#FF5722] hover:bg-[#E64A19] px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer shrink-0 active:scale-95"
                      >
                        <Mic className="h-3.5 w-3.5" />
                        <span>Train my voice</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-[8px] border border-[#2A2A30] bg-[#111113] p-4 text-xs text-slate-400">
                Wake word listening is currently off. Turn it on above to choose a trigger phrase, tune sensitivity, or train your personal voice profile.
              </div>
            )}
          </div>
        )}

        {activeSection === "system" && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-[#2A2A30] pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-white">System & Shortcut</h2>
              <p className="mt-1 text-xs text-slate-400">
                Manage startup behavior, privacy metrics, and your global voice typing hotkey.
              </p>
            </div>

            <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30]">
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
                      className={`rounded-[6px] border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                        isRecordingShortcut
                          ? "border-[#FF5722]/60 bg-[#FF5722]/15 text-[#FF7A50]"
                          : "border-[#2A2A30] bg-[#111113] hover:bg-white/[0.08] text-slate-200"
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
                        className="inline-flex items-center gap-1 rounded-[6px] border border-[#2A2A30] bg-[#111113] hover:bg-white/[0.08] px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 transition cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>
                </div>

                {isRecordingShortcut && (
                  <div className="ml-7 rounded-[6px] border border-[#FF5722]/40 bg-[#FF5722]/[0.08] px-3 py-2 text-xs text-[#FF8A65] flex items-center justify-between gap-2">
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
                  <div className="ml-7 rounded-[6px] border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300 flex items-center gap-2">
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

              <HudPositionPreview value={overlayPosition} onChange={setOverlayPosition} />
            </div>
          </div>
        )}

        {activeSection === "hardware" && (
          <div className="flex flex-col gap-6">
            <div className="border-b border-[#2A2A30] pb-4">
              <h2 className="text-lg font-semibold tracking-tight text-white">Hardware & Updates</h2>
              <p className="mt-1 text-xs text-slate-400">
                Detected local compute profile and application version management.
              </p>
            </div>

            {/* Hardware Diagnostic Console */}
            <div className="rounded-[8px] border border-[#2A2A30] bg-[#111113] overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#2A2A30] px-4 py-3 text-xs">
                <span className="flex items-center gap-2 text-slate-400">
                  <Cpu className="h-3.5 w-3.5 text-slate-500" />
                  Processor
                </span>
                <span className="font-mono text-slate-100 truncate max-w-[320px]" title={cpuName}>
                  {cpuName}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-[#2A2A30] px-4 py-3 text-xs">
                <span className="flex items-center gap-2 text-slate-400">
                  <Zap className="h-3.5 w-3.5 text-[#FF5722]" />
                  Acceleration
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {accelerationLabel}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-[#2A2A30] px-4 py-3 text-xs">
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
                  Speech engine
                </span>
                <span className="font-mono text-slate-200">
                  {englishEnginePreference === "whisper"
                    ? "Whisper Small (English)"
                    : "Moonshine v2 (Streaming)"}
                </span>
              </div>
            </div>

            <div className="h-px bg-white/[0.06]" />

            {/* Software Updates */}
            <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] p-4 flex flex-wrap items-center justify-between gap-4">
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
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2A2A30] bg-[#111113] hover:bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-slate-200 transition cursor-pointer active:scale-95"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
                    <span>Check for updates</span>
                  </button>
                )}

                {updateStatus === "checking" && (
                  <div className="inline-flex items-center gap-2 rounded-[6px] border border-[#2A2A30] bg-[#111113] px-3.5 py-2 text-xs text-slate-300">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#FF5722]" />
                    <span>Checking for updates…</span>
                  </div>
                )}

                {updateStatus === "up-to-date" && (
                  <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>You are up to date</span>
                  </div>
                )}

                {updateStatus === "available" && (
                  <button
                    type="button"
                    onClick={() => onOpenUpdateModal?.()}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#FF5722] hover:bg-[#E64A19] px-3.5 py-2 text-xs font-semibold text-white transition cursor-pointer active:scale-95"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Install update ({availableVersion})</span>
                  </button>
                )}

                {updateStatus === "error" && (
                  <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-red-500/25 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300">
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
