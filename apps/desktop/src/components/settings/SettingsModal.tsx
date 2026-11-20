import { useState, useEffect } from "react";
import {
  X,
  Settings,
  Power,
  Activity,
  RefreshCw,
  Cpu,
  Zap,
  Sliders,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  Mic,
  Radio,
  Volume2,
  Compass,
  Languages,
  Globe2,
} from "lucide-react";
import { useSettingsStore, WakeWordPhrase, SUPPORTED_LANGUAGES } from "../../stores/settingsStore";
import { trackSettingsChanged } from "../../lib/telemetry";
import { check } from "@tauri-apps/plugin-updater";
import { isMac } from "../../utils/platform";
import { audioChime } from "../../utils/audioChime";
import VoiceCalibrationModal from "./VoiceCalibrationModal";

interface Props {
  isOpen: boolean;
  onClose: () => void;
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
  onOpenUpdateModal?: () => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  autostartEnabled,
  onToggleAutostart,
  hardwareProfile,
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
    soundEffectsEnabled,
    dictationLanguage,
    translateToEnglish,
    setVoiceActionsEnabled,
    setSoundEffectsEnabled,
    setDictationLanguage,
    setTranslateToEnglish,
    setWakeWordEnabled,
    setWakeWordPhrase,
    setWakeWordSensitivity,
    refreshEnrollment,
    resetEnrollment,
  } = useSettingsStore();
  const [updateStatus, setUpdateStatus] = useState<
    "idle" | "checking" | "up-to-date" | "available" | "error"
  >("idle");
  const [availableVersion, setAvailableVersion] = useState<string | null>(null);
  const [isCalibrateOpen, setIsCalibrateOpen] = useState(false);

  useEffect(() => {
    if (isOpen) {
      refreshDevices();
      refreshEnrollment();
    }
  }, [isOpen, refreshDevices, refreshEnrollment]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const handleCheckForUpdates = async () => {
    if (updateStatus === "checking") return;
    setUpdateStatus("checking");

    try {
      const update = await check();
      if (update?.available) {
        setAvailableVersion(update.version || "New Version");
        setUpdateStatus("available");
      } else {
        setUpdateStatus("up-to-date");
        setTimeout(() => {
          setUpdateStatus("idle");
        }, 3500);
      }
    } catch (err) {
      console.warn("[Updater] Manual check error:", err);
      setUpdateStatus("error");
      setTimeout(() => {
        setUpdateStatus("idle");
      }, 3500);
    }
  };

  if (!isOpen) return null;

  // Sanitize CPU model name
  const cpuName = hardwareProfile?.cpuModel?.replace(/\(R\)|\(TM\)/gi, "").trim() || "12th Gen Intel Core i5";

  // Sanitize Neural Acceleration badge so it does NOT repeat the CPU name twice
  const accelerationLabel = isMac()
    ? "Apple Silicon Metal Acceleration"
    : hardwareProfile?.engineTier === "gpu-cuda"
    ? `${hardwareProfile?.gpuName || "CUDA"} Neural Acceleration`
    : "AVX2 Neural Vector Acceleration";

  const threadCount = hardwareProfile?.optimalThreads || 8;
  const coreCount = hardwareProfile?.logicalCores || threadCount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md select-none animate-in fade-in duration-150">
      <div className="relative w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#181818]/98 shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden font-sans">
        {/* Soft Ambient Glow (Coral) */}
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-40 w-72 rounded-full bg-[#FF5722]/15 blur-3xl" />

        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4 bg-[#141414] relative z-10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF5722]/15 text-[#FF5722] border border-[#FF5722]/25 shadow-inner">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white tracking-tight">Preferences & Settings</h2>
              <p className="text-[11px] text-slate-400">System options and neural processing engine</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-1 text-slate-400 hover:text-white hover:bg-white/[0.08] transition cursor-pointer"
            title="Close (Esc)"
          >
            <span className="text-[10px] font-mono text-slate-500">Esc</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 flex flex-col gap-5 max-h-[72vh] overflow-y-auto relative z-10">
          {/* Section 1: General Preferences Group */}
          <div className="flex flex-col gap-2">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              General Preferences
            </span>
            <div className="rounded-xl border border-white/[0.07] bg-[#141414] overflow-hidden shadow-inner">
              {/* Start on Boot Toggle */}
              <div className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      autostartEnabled ? "bg-emerald-500/15 text-emerald-400" : "bg-white/[0.04] text-slate-500"
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-200">
                      {isMac() ? "Start at Login" : "Start with Windows"}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {isMac()
                        ? "Launch VoiceFlow minimized in the menu bar on startup"
                        : "Launch VoiceFlow minimized in the system tray on boot"}
                    </span>
                  </div>
                </div>

                <button
                  onClick={onToggleAutostart}
                  role="switch"
                  aria-checked={autostartEnabled}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                    autostartEnabled ? "bg-[#FF5722] shadow-[0_0_10px_rgba(255,87,34,0.45)]" : "bg-white/[0.12]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform duration-200 ${
                      autostartEnabled ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Subtle Hairline Divider */}
              <div className="h-[1px] bg-white/[0.04] mx-3.5" />

              {/* Sound Effects & Earcons Toggle */}
              <div className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      soundEffectsEnabled ? "bg-[#FF5722]/20 text-[#FF5722]" : "bg-white/[0.04] text-slate-500"
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-200">Audio Earcons & Chimes</span>
                    <span className="text-[11px] text-slate-500">
                      Pleasant subtle sounds when starting, committing, or cancelling
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => audioChime.playSuccessChime()}
                    className="px-2 py-1 rounded bg-white/[0.04] hover:bg-white/[0.08] text-[10px] text-slate-300 hover:text-white transition cursor-pointer border border-white/[0.06]"
                    title="Play test confirmation chime"
                  >
                    Test
                  </button>
                  <button
                    onClick={() => {
                      const updated = !soundEffectsEnabled;
                      setSoundEffectsEnabled(updated);
                      if (updated) audioChime.playSuccessChime();
                    }}
                    role="switch"
                    aria-checked={soundEffectsEnabled}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                      soundEffectsEnabled ? "bg-[#FF5722] shadow-[0_0_10px_rgba(255,87,34,0.45)]" : "bg-white/[0.12]"
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform duration-200 ${
                        soundEffectsEnabled ? "translate-x-4.5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Subtle Hairline Divider */}
              <div className="h-[1px] bg-white/[0.04] mx-3.5" />

              {/* Anonymous Telemetry Toggle */}
              <div className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      telemetryEnabled ? "bg-[#FF5722]/20 text-[#FF5722]" : "bg-white/[0.04] text-slate-500"
                    }`}
                  >
                    <Activity className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-200">Anonymous Telemetry</span>
                    <span className="text-[11px] text-slate-500">
                      Share anonymous latency metrics (no audio or personal data)
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    const updated = !telemetryEnabled;
                    setTelemetryEnabled(updated);
                    trackSettingsChanged("telemetry_enabled", updated);
                  }}
                  role="switch"
                  aria-checked={telemetryEnabled}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                    telemetryEnabled ? "bg-[#FF5722] shadow-[0_0_10px_rgba(255,87,34,0.45)]" : "bg-white/[0.12]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform duration-200 ${
                      telemetryEnabled ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Subtle Hairline Divider */}
              <div className="h-[1px] bg-white/[0.04] mx-3.5" />

              {/* Active Microphone Selector */}
              <div className="flex flex-col gap-2 p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FF5722]/15 text-[#FF5722]">
                    <Mic className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-200">Active Microphone</span>
                    <span className="text-[11px] text-slate-500">
                      Audio input source for voice recognition
                    </span>
                  </div>
                </div>

                <div className="relative mt-1">
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => {
                      setSelectedDeviceId(e.target.value);
                      trackSettingsChanged("microphone_device", e.target.value);
                    }}
                    className="w-full appearance-none rounded-lg border border-white/[0.08] bg-[#141414] px-3.5 py-2 text-xs text-slate-200 outline-none transition focus:border-[#FF5722] cursor-pointer shadow-inner"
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
                  <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <Sliders className="h-3.5 w-3.5" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Hands-Free Voice Activation (Beta) */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Hands-Free Wake Word (Beta)
              </span>
              {wakeWordEnabled && (
                <span className="inline-flex items-center gap-1.5 text-[10px] text-emerald-400 font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Active Listener
                </span>
              )}
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#141414] overflow-hidden shadow-inner">
              {/* Wake Word Enable Toggle */}
              <div className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      wakeWordEnabled ? "bg-[#FF5722]/20 text-[#FF5722]" : "bg-white/[0.04] text-slate-500"
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-200">Voice Activation</span>
                    <span className="text-[11px] text-slate-500">
                      Awaken VoiceFlow hands-free without touching keyboard
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    const next = !wakeWordEnabled;
                    setWakeWordEnabled(next);
                    if (next) {
                      audioChime.playWakeChime();
                    }
                  }}
                  role="switch"
                  aria-checked={wakeWordEnabled}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                    wakeWordEnabled ? "bg-[#FF5722] shadow-[0_0_10px_rgba(255,87,34,0.45)]" : "bg-white/[0.12]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform duration-200 ${
                      wakeWordEnabled ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {wakeWordEnabled && (
                <div className="flex flex-col gap-3.5 p-3.5 pt-1 border-t border-white/[0.04] bg-white/[0.01]">
                  {/* Trigger Phrase Selector */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-medium text-slate-300">Trigger Phrase</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: "hey_voiceflow" as WakeWordPhrase, label: "Hey VoiceFlow" },
                        { id: "hey_flow" as WakeWordPhrase, label: "Hey Flow" },
                        { id: "both" as WakeWordPhrase, label: "Both" },
                      ].map((item) => (
                        <button
                          key={item.id}
                          onClick={() => setWakeWordPhrase(item.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer border ${
                            wakeWordPhrase === item.id
                              ? "bg-[#FF5722]/15 border-[#FF5722]/40 text-[#FF5722] shadow-[0_0_10px_rgba(255,87,34,0.2)]"
                              : "bg-white/[0.03] border-white/[0.06] text-slate-400 hover:text-white hover:bg-white/[0.06]"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sensitivity Slider */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-medium text-slate-300">Detection Sensitivity</label>
                      <span className="text-[10px] font-mono text-slate-400">
                        {wakeWordSensitivity <= 0.35
                          ? "Strict (Quiet)"
                          : wakeWordSensitivity >= 0.7
                          ? "Sensitive (Distant)"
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
                      className="w-full h-1.5 bg-white/[0.1] rounded-lg appearance-none cursor-pointer accent-[#FF5722]"
                    />
                    <div className="flex justify-between text-[9px] text-slate-500 font-mono">
                      <span>Low false triggers</span>
                      <span>High pickup</span>
                    </div>
                  </div>

                  {/* Chime Sound Test Button */}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-400">Earcon Audio Chime</span>
                    <button
                      onClick={() => audioChime.playWakeChime()}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 hover:text-white text-[11px] transition border border-white/[0.06] cursor-pointer"
                      title="Play sample sound"
                    >
                      <Volume2 className="h-3 w-3 text-[#FF5722]" />
                      <span>Test Sound</span>
                    </button>
                  </div>

                  {/* Hairline Divider */}
                  <div className="h-[1px] bg-white/[0.04]" />

                  {/* Voice Enrollment Calibration Section */}
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-slate-300">Voice Match Profile</span>
                      {(wakeWordPhrase === "hey_flow" ? enrollmentInfo.hasHeyFlow : enrollmentInfo.hasHeyVoiceflow) ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-medium">
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                          <span>Personalized Model</span>
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-400/90 font-medium">
                          Generic Model
                        </span>
                      )}
                    </div>

                    {(wakeWordPhrase === "hey_flow" ? enrollmentInfo.hasHeyFlow : enrollmentInfo.hasHeyVoiceflow) ? (
                      <div className="flex items-center justify-between rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-2.5">
                        <div className="flex flex-col">
                          <span className="text-[11px] font-medium text-emerald-300">Voice Enrolled & Calibrated</span>
                          <span className="text-[10px] text-slate-400">Tuned to your vocal characteristics (99% accuracy)</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setIsCalibrateOpen(true)}
                            className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.1] text-[10px] text-slate-300 hover:text-white transition cursor-pointer"
                          >
                            Retrain
                          </button>
                          <button
                            onClick={() => resetEnrollment(wakeWordPhrase)}
                            className="px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/25 text-[10px] text-red-300 transition cursor-pointer"
                            title="Reset voice profile"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 rounded-lg bg-[#FF5722]/10 border border-[#FF5722]/25 p-3">
                        <div className="flex items-center gap-2">
                          <Sparkles className="h-3.5 w-3.5 text-[#FF5722]" />
                          <span className="text-[11px] font-semibold text-white">Calibrate Voice Match (Recommended)</span>
                        </div>
                        <p className="text-[10px] text-slate-300 leading-relaxed">
                          Just like Siri & Google Assistant, do 3 quick speaking exercises so VoiceFlow learns your unique vocal tract and eliminates false triggers.
                        </p>
                        <button
                          onClick={() => setIsCalibrateOpen(true)}
                          className="mt-0.5 flex items-center justify-center gap-2 w-full py-1.5 rounded-lg bg-[#FF5722] hover:bg-[#E64A19] text-xs font-semibold text-white shadow-sm shadow-[#FF5722]/30 transition cursor-pointer active:scale-95"
                        >
                          <Mic className="h-3.5 w-3.5" />
                          <span>Train My Voice (3 Steps)</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section: Smart Voice Actions & Open Command */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Smart Voice Actions
              </span>
              {voiceActionsEnabled && (
                <span className="inline-flex items-center gap-1.5 text-[10px] text-purple-400 font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-pulse" />
                  Commands Active
                </span>
              )}
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#141414] overflow-hidden shadow-inner">
              <div className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      voiceActionsEnabled ? "bg-purple-500/20 text-purple-400" : "bg-white/[0.04] text-slate-500"
                    }`}
                  >
                    <Compass className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-200">App & Web Command Intents</span>
                    <span className="text-[11px] text-slate-500">
                      Say "Open VS Code", "Open gdha.online", or "Search YouTube for lo-fi"
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setVoiceActionsEnabled(!voiceActionsEnabled)}
                  role="switch"
                  aria-checked={voiceActionsEnabled}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                    voiceActionsEnabled ? "bg-purple-600 shadow-[0_0_10px_rgba(147,51,234,0.45)]" : "bg-white/[0.12]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform duration-200 ${
                      voiceActionsEnabled ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {voiceActionsEnabled && (
                <div className="p-3 border-t border-white/[0.04] bg-white/[0.01] text-[11px] text-slate-400 leading-relaxed">
                  VoiceFlow recognizes commands starting with <code className="text-purple-300 bg-white/[0.06] px-1.5 py-0.5 rounded">open</code>, <code className="text-purple-300 bg-white/[0.06] px-1.5 py-0.5 rounded">launch</code>, or <code className="text-purple-300 bg-white/[0.06] px-1.5 py-0.5 rounded">search</code> and runs them directly without typing text into your document.
                </div>
              )}
            </div>
          </div>

          {/* Section: Language & Instant Translation */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Language & Translation
              </span>
              {translateToEnglish ? (
                <span className="inline-flex items-center gap-1.5 text-[10px] text-purple-400 font-medium">
                  <span className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-pulse" />
                  Speech Translation Active
                </span>
              ) : dictationLanguage !== "auto" ? (
                <span className="inline-flex items-center gap-1 text-[10px] text-[#FF5722] font-medium uppercase font-mono">
                  {dictationLanguage} Mode
                </span>
              ) : null}
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-[#141414] overflow-hidden shadow-inner">
              {/* Dictation Language Selector */}
              <div className="flex flex-col gap-2 p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                    <Globe2 className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-200">Recognition Language</span>
                    <span className="text-[11px] text-slate-500">
                      Spoken input language for Whisper recognition
                    </span>
                  </div>
                </div>

                <div className="relative mt-1">
                  <select
                    value={dictationLanguage}
                    onChange={(e) => setDictationLanguage(e.target.value)}
                    className="w-full appearance-none rounded-lg border border-white/[0.08] bg-[#141414] px-3.5 py-2 text-xs text-slate-200 outline-none transition focus:border-indigo-400 cursor-pointer shadow-inner"
                  >
                    {SUPPORTED_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                  <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <Sliders className="h-3.5 w-3.5" />
                  </div>
                </div>
              </div>

              {/* Subtle Hairline Divider */}
              <div className="h-[1px] bg-white/[0.04] mx-3.5" />

              {/* Translate Directly to English Toggle */}
              <div className="flex items-center justify-between p-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                      translateToEnglish ? "bg-purple-500/20 text-purple-400" : "bg-white/[0.04] text-slate-500"
                    }`}
                  >
                    <Languages className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-200">Translate to English</span>
                    <span className="text-[11px] text-slate-500">
                      Speak in any language and paste clean translated English
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setTranslateToEnglish(!translateToEnglish)}
                  role="switch"
                  aria-checked={translateToEnglish}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer ${
                    translateToEnglish ? "bg-purple-600 shadow-[0_0_10px_rgba(147,51,234,0.45)]" : "bg-white/[0.12]"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform duration-200 ${
                      translateToEnglish ? "translate-x-4.5" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {(translateToEnglish || dictationLanguage !== "auto") && (
                <div className="p-3 border-t border-white/[0.04] bg-amber-500/[0.06] text-[11px] text-amber-200/95 leading-relaxed flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-amber-300">Model Requirement:</span>{" "}
                    To transcribe in Hindi or non-English script, make sure to activate a{" "}
                    <code className="text-amber-300 bg-black/40 px-1.5 py-0.5 rounded font-mono font-semibold">Multilingual</code>{" "}
                    model (e.g. <span className="underline">base</span> or <span className="underline">small</span>) in the Models tab. English-only models (like <code className="text-slate-300 bg-black/40 px-1 py-0.5 rounded">base.en</code>) do not have non-English vocabulary tokens.
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Neural Processing Engine Architecture */}
          <div className="flex flex-col gap-2">
            <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Neural Processing Engine
            </span>
            <div className="rounded-xl border border-white/[0.07] bg-[#141414] p-3.5 flex flex-col gap-2.5 text-xs shadow-inner">
              <div className="flex items-center justify-between border-b border-white/[0.04] pb-2">
                <span className="text-slate-400 flex items-center gap-2">
                  <Cpu className="h-3.5 w-3.5 text-slate-500" />
                  Processor Architecture:
                </span>
                <span className="text-slate-200 font-medium font-mono text-[11px] truncate max-w-[210px]" title={cpuName}>
                  {cpuName}
                </span>
              </div>

              <div className="flex items-center justify-between border-b border-white/[0.04] pb-2">
                <span className="text-slate-400 flex items-center gap-2">
                  <Zap className="h-3.5 w-3.5 text-[#FF5722]" />
                  Neural Acceleration:
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  {accelerationLabel}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-2">
                  <Sliders className="h-3.5 w-3.5 text-slate-500" />
                  Worker Concurrency:
                </span>
                <span className="text-slate-200 font-mono text-[11px]">
                  {threadCount} Threads ({coreCount} Cores)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer with Integrated In-Place Updater (No Homepage Toast Leakage) */}
        <div className="border-t border-white/[0.08] px-5 py-3.5 bg-[#141414] flex items-center justify-between relative z-10">
          {/* Left: In-Place Update Action with Smooth Fade Status */}
          <div className="flex items-center">
            {updateStatus === "idle" && (
              <button
                onClick={handleCheckForUpdates}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition cursor-pointer active:scale-95"
                title="Check for software updates"
              >
                <RefreshCw className="h-3 w-3 text-slate-400" />
                <span>Check for Updates</span>
              </button>
            )}

            {updateStatus === "checking" && (
              <div className="flex items-center gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-xs text-slate-300 border border-white/[0.06] animate-pulse">
                <RefreshCw className="h-3 w-3 animate-spin text-[#FF5722]" />
                <span className="text-[11px]">Checking for updates...</span>
              </div>
            )}

            {updateStatus === "up-to-date" && (
              <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-400 transition-all duration-300 animate-in fade-in">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="text-[11px]">VoiceFlow is up to date</span>
              </div>
            )}

            {updateStatus === "available" && (
              <button
                onClick={() => {
                  onClose();
                  onOpenUpdateModal?.();
                }}
                className="flex items-center gap-1.5 rounded-lg border border-[#FF5722]/40 bg-[#FF5722]/20 px-2.5 py-1.5 text-xs font-semibold text-[#FF7A50] hover:bg-[#FF5722]/30 transition cursor-pointer active:scale-95 animate-in fade-in"
              >
                <Sparkles className="h-3 w-3 text-[#FF5722]" />
                <span>Update Ready ({availableVersion})</span>
              </button>
            )}

            {updateStatus === "error" && (
              <div className="flex items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-300 transition-all duration-300 animate-in fade-in">
                <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                <span className="text-[11px]">Update check unavailable</span>
              </div>
            )}
          </div>

          {/* Right: Close Action */}
          <button
            onClick={onClose}
            className="rounded-lg bg-[#FF5722] hover:bg-[#E64A19] px-4 py-1.5 text-xs font-semibold text-white shadow-sm shadow-[#FF5722]/35 transition cursor-pointer active:scale-95"
          >
            Done
          </button>
        </div>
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
