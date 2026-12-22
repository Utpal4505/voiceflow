import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState, useRef, useCallback } from "react";
import AudioStudio from "../components/audio/AudioStudio";
import HistoryView from "../components/history/HistoryView";
import SettingsView, { type SettingsSection } from "../components/settings/SettingsView";
import OutputModesView from "../components/settings/OutputModesView";
import CommandSearchModal, { type WorkspaceViewId } from "../components/common/CommandSearchModal";
import UpdateModal from "../components/updater/UpdateModal";
import { useAudio } from "../hooks/useAudio";
import { useWebSocket } from "../hooks/useWebSocket";
import { useSettingsStore } from "../stores/settingsStore";
import { useHistoryStore } from "../stores/historyStore";
import VoiceFlowLogo from "../components/common/VoiceFlowLogo";
import { isMac } from "../utils/platform";
import {
  Cpu,
  History,
  Languages,
  Loader2,
  Mic,
  Radio,
  Search,
  Sliders,
  Sparkles,
} from "lucide-react";
import {
  trackAppLaunched,
  trackSpeechStarted,
  trackSpeechPassed,
  trackSpeechFailed,
} from "../lib/telemetry";

export default function MainWindow() {
  const [activeView, setActiveView] = useState<WorkspaceViewId>("studio");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [autostartEnabled, setAutostartEnabled] = useState(false);

  const currentSessionIdRef = useRef<string | null>(null);
  const startTimeRef = useRef<number>(0);
  const hasInsertedRef = useRef(false);
  const hasTriggeredInitialDownloadRef = useRef(false);
  const triggerUpdateCheckRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    invoke<boolean>("get_autostart_status")
      .then((enabled) => setAutostartEnabled(enabled))
      .catch(() => {});
    trackAppLaunched();

    let unlisten: (() => void) | undefined;
    listen<boolean>("autostart-changed", (event) => {
      if (typeof event.payload === "boolean") {
        setAutostartEnabled(event.payload);
      }
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, []);

  const handleToggleAutostart = async () => {
    try {
      const updated = await invoke<boolean>("set_autostart_status", {
        enabled: !autostartEnabled,
      });
      setAutostartEnabled(updated);
    } catch (err) {
      console.error("Failed to toggle autostart:", err);
    }
  };

  const {
    selectedDeviceId,
    availableDevices,
    setSelectedDeviceId,
    englishEnginePreference,
    globalShortcut,
    wakeWordEnabled,
    outputConfig,
    autoPauseStatus,
    initDeviceListener,
  } = useSettingsStore();

  const {
    isConnected,
    status: wsStatus,
    sessionState,
    sessionError,
    transcript,
    models,
    downloadProgressMap,
    hardwareProfile,
    downloadModel,
    deleteModel,
    setActiveModel,
    startSession,
    sendAudioChunk,
    stopSession,
    cancelSession,
    resetSession,
  } = useWebSocket();

  const sessionStateRef = useRef(sessionState);
  sessionStateRef.current = sessionState;

  const { history, addHistoryItem } = useHistoryStore();

  const hasTrackedLaunchRef = useRef(false);
  useEffect(() => {
    if (hardwareProfile && !hasTrackedLaunchRef.current) {
      hasTrackedLaunchRef.current = true;
      trackAppLaunched({
        engineTier: hardwareProfile.engineTier,
        recommendedModelId: hardwareProfile.recommendedModelId,
        cpuModel: hardwareProfile.cpuModel,
        logicalCores: hardwareProfile.logicalCores,
      });
    }
  }, [hardwareProfile]);

  const handleAudioChunk = useCallback(
    (chunk: ArrayBuffer, seq: number) => {
      if (currentSessionIdRef.current && isConnected) {
        sendAudioChunk(currentSessionIdRef.current, seq, chunk);
      }
    },
    [isConnected, sendAudioChunk]
  );

  const handleAudioChunkRef = useRef(handleAudioChunk);
  handleAudioChunkRef.current = handleAudioChunk;

  const onChunkCallback = useCallback((chunk: ArrayBuffer, seq: number) => {
    handleAudioChunkRef.current(chunk, seq);
  }, []);

  const { isRecording, volume, isSilent, error, startRecording, stopRecording } =
    useAudio(onChunkCallback);

  const stopRecordingRef = useRef(stopRecording);
  stopRecordingRef.current = stopRecording;
  const startRecordingRef = useRef(startRecording);
  startRecordingRef.current = startRecording;

  const handleFinalizeTranscription = useCallback(
    (finalText: string) => {
      const cleanText = finalText.trim();
      if (hasInsertedRef.current || !cleanText) return;
      hasInsertedRef.current = true;

      const durationMs = Date.now() - (startTimeRef.current || Date.now());

      addHistoryItem({
        text: cleanText,
        rawText: transcript?.rawText,
        appliedMode: transcript?.appliedMode,
        timestamp: Date.now(),
        durationMs,
        mode: "en",
        modelId: transcript?.metrics?.modelId,
      });

      const activeM = models.find((m) => m.active);
      trackSpeechPassed({
        sessionId: currentSessionIdRef.current || undefined,
        source: "main_window",
        audioDurationSec: durationMs / 1000,
        wordCount: cleanText.split(/\s+/).filter(Boolean).length,
        totalLatencyMs: durationMs,
        rtf: transcript?.metrics?.rtf,
        modelId: transcript?.metrics?.modelId || activeM?.id,
        engineTier: transcript?.metrics?.engineTier,
      });
    },
    [addHistoryItem, models, transcript]
  );

  const handleFinalizeTranscriptionRef = useRef(handleFinalizeTranscription);
  handleFinalizeTranscriptionRef.current = handleFinalizeTranscription;

  const handleStartDictation = useCallback(async () => {
    if (currentSessionIdRef.current) {
      resetSession(currentSessionIdRef.current);
    }
    const sessionId = crypto.randomUUID();
    currentSessionIdRef.current = sessionId;
    startTimeRef.current = Date.now();
    hasInsertedRef.current = false;

    const {
      englishEnginePreference: enginePref,
      outputConfig: outCfg,
      appModeRules: modeRules,
    } = useSettingsStore.getState();

    const activeM = models.find((m) => m.active);
    trackSpeechStarted({
      sessionId,
      source: "main_window",
      modelId: activeM?.id,
    });

    invoke("begin_external_audio_guard").catch(() => {});

    const started = await startRecordingRef.current();
    if (!started) {
      invoke("end_external_audio_guard").catch(() => {});
      trackSpeechFailed({
        sessionId,
        source: "main_window",
        stage: "mic_permission",
        reason: "mic_acquisition_failed",
        errorMessage: error || "Microphone stream failed to initialize",
        durationMs: 0,
        modelId: activeM?.id,
      });
      currentSessionIdRef.current = null;
      return;
    }

    startSession(sessionId, {
      enginePreference: enginePref,
      outputConfig: outCfg,
      appModeRules: modeRules,
      appContext: { appName: "VoiceFlow Studio", windowTitle: "", category: "default" },
    });
  }, [startSession, resetSession, models, error]);

  const handleStartDictationRef = useRef(handleStartDictation);
  handleStartDictationRef.current = handleStartDictation;

  const handleStopDictation = useCallback(() => {
    invoke("end_external_audio_guard").catch(() => {});
    if (sessionStateRef.current === "recording" && currentSessionIdRef.current) {
      stopSession(currentSessionIdRef.current);
      stopRecordingRef.current();
    }
  }, [stopSession]);

  const handleStopDictationRef = useRef(handleStopDictation);
  handleStopDictationRef.current = handleStopDictation;

  const handleToggleDictation = useCallback(() => {
    if (sessionStateRef.current === "recording") {
      handleStopDictationRef.current();
    } else {
      handleStartDictationRef.current();
    }
  }, []);

  const handleToggleDictationRef = useRef(handleToggleDictation);
  handleToggleDictationRef.current = handleToggleDictation;

  const handleCancelDictation = useCallback(() => {
    invoke("end_external_audio_guard").catch(() => {});
    if (currentSessionIdRef.current) {
      cancelSession(currentSessionIdRef.current);
      currentSessionIdRef.current = null;
    }
    stopRecordingRef.current();
    hasInsertedRef.current = false;
  }, [cancelSession]);

  const handleCancelDictationRef = useRef(handleCancelDictation);
  handleCancelDictationRef.current = handleCancelDictation;

  useEffect(() => {
    if (sessionState === "recording" && transcript?.text) {
      setLiveText(transcript.text);
    } else if (sessionState === "done" && transcript?.text) {
      setLiveText(transcript.text);
      if (!hasInsertedRef.current) {
        handleFinalizeTranscriptionRef.current(transcript.text);
      }
    } else if (sessionState === "error" && currentSessionIdRef.current) {
      const activeM = models.find((m) => m.active);
      trackSpeechFailed({
        sessionId: currentSessionIdRef.current,
        source: "main_window",
        stage: "transcription",
        reason: "engine_session_error",
        errorMessage: sessionError || "Engine session error",
        durationMs: Date.now() - (startTimeRef.current || Date.now()),
        modelId: activeM?.id,
      });
    }
  }, [sessionState, transcript, sessionError, models]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
        return;
      }

      const isDictating = isRecording || sessionState === "recording";
      if (isDictating) {
        if (e.key === "Enter") {
          e.preventDefault();
          handleStopDictationRef.current();
        } else if (e.key === "Escape") {
          e.preventDefault();
          handleCancelDictationRef.current();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isRecording, sessionState]);

  useEffect(() => {
    const unlisten = initDeviceListener();
    return () => unlisten();
  }, [initDeviceListener]);

  useEffect(() => {
    if (
      isConnected &&
      models.length > 0 &&
      !hasTriggeredInitialDownloadRef.current
    ) {
      hasTriggeredInitialDownloadRef.current = true;
      const anyInstalled = models.some((m) => m.installed);
      const isMoonshineDownloading = typeof downloadProgressMap["moonshine-small-streaming"] === "number";

      if (!anyInstalled && !isMoonshineDownloading) {
        downloadModel("moonshine-small-streaming");
      }
    }
  }, [isConnected, models, downloadProgressMap, downloadModel]);

  useEffect(() => {
    let unlistenToggle: (() => void) | undefined;
    let unlistenSubmit: (() => void) | undefined;
    let unlistenCancel: (() => void) | undefined;

    async function registerEvents() {
      try {
        unlistenToggle = await listen("dictation:toggle", () => {
          handleToggleDictationRef.current();
        });
        unlistenSubmit = await listen("dictation:submit", () => {
          handleStopDictationRef.current();
        });
        unlistenCancel = await listen("dictation:cancel", () => {
          handleCancelDictationRef.current();
        });
      } catch {
        // Plain web browser mode
      }
    }

    registerEvents();

    return () => {
      unlistenToggle?.();
      unlistenSubmit?.();
      unlistenCancel?.();
    };
  }, []);

  const activeModel = models.find((m) => m.active);
  const installedStorageMb = models
    .filter((m) => m.installed)
    .reduce((sum, m) => sum + m.sizeMb, 0);

  const workspaceNav: Array<{
    id: WorkspaceViewId;
    label: string;
    icon: typeof Mic;
    count?: number;
  }> = [
    { id: "studio", label: "Studio", icon: Mic },
    { id: "history", label: "History", icon: History, count: history.length },
    { id: "output", label: "Output & Modes", icon: Sparkles },
  ];

  const settingsNav: Array<{
    id: SettingsSection;
    label: string;
    icon: typeof Languages;
    badge?: string;
  }> = [
    { id: "speech", label: "Speech & Engine", icon: Languages },
    { id: "audio", label: "Audio & Mic", icon: Mic },
    { id: "wake-word", label: "Wake Word", icon: Radio, badge: wakeWordEnabled ? "On" : undefined },
    { id: "system", label: "System & Shortcut", icon: Sliders },
    { id: "hardware", label: "Hardware & Updates", icon: Cpu },
  ];

  const isSettingsView =
    activeView === "speech" ||
    activeView === "audio" ||
    activeView === "wake-word" ||
    activeView === "system" ||
    activeView === "hardware";

  return (
    <div className="flex h-screen flex-col bg-[#111113] text-[#F4F4F6] select-none overflow-hidden font-sans">
      {/* Compact Top Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between px-4 gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <VoiceFlowLogo className="h-6 w-6 rounded-[6px]" />
          <span className="text-xs font-semibold tracking-tight text-[#F4F4F6]">VoiceFlow</span>
        </div>

        <button
          type="button"
          onClick={() => setIsSearchOpen(true)}
          className="flex w-full max-w-xs items-center justify-between gap-3 rounded-[6px] border border-[#2A2A30] bg-[#17171A] hover:border-[#3B3B44] px-3 py-1.5 text-xs text-[#6E6E78] cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Search settings and views...</span>
          </span>
          <kbd className="vf-keycap text-[10px]">{isMac() ? "⌘K" : "Ctrl+K"}</kbd>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {autoPauseStatus.paused ? (
            <div className="flex items-center gap-2 rounded-[6px] border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-2.5 py-1 text-[11px] font-medium text-[#F59E0B]">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              <span>Paused in {autoPauseStatus.reason || "quiet app"}</span>
            </div>
          ) : isRecording ? (
            <div className="flex items-center gap-2 rounded-[6px] border border-[#FF5722]/40 bg-[#FF5722]/12 px-2.5 py-1 text-[11px] font-medium text-[#FF7A50]">
              <span className="h-2 w-2 rounded-full bg-[#FF5722]" />
              <span>Listening</span>
            </div>
          ) : sessionState === "processing" ? (
            <div className="flex items-center gap-2 rounded-[6px] border border-[#FF5722]/40 bg-[#FF5722]/12 px-2.5 py-1 text-[11px] font-medium text-[#FF7A50]">
              <Loader2 className="h-3 w-3 animate-spin text-[#FF5722]" />
              <span>Transcribing</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-[6px] border border-[#2A2A30] bg-[#17171A] px-2.5 py-1 text-[11px] text-[#A1A1AA]">
              <span
                className={`h-2 w-2 rounded-full ${
                  isConnected ? "bg-[#10B981]" : "bg-[#F59E0B]"
                }`}
              />
              <span>{isConnected ? "Engine ready" : `Engine: ${wsStatus}`}</span>
            </div>
          )}
        </div>
      </header>

      <UpdateModal currentVersion="v0.4.0" triggerCheckRef={triggerUpdateCheckRef} />
      <CommandSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectView={setActiveView}
      />

      {/* Unified Left Rail + Raised Content Shell */}
      <div className="flex flex-1 min-h-0 px-3 pb-3 gap-3">
        <aside className="flex w-52 shrink-0 flex-col justify-between py-1">
          <nav className="flex flex-col gap-5" aria-label="Primary navigation">
            <div className="flex flex-col gap-0.5">
              {workspaceNav.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`vf-instant flex items-center justify-between rounded-[6px] px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      active
                        ? "bg-[#1E1E22] text-[#F4F4F6] border border-[#2A2A30]"
                        : "text-[#A1A1AA] border border-transparent hover:bg-[#17171A] hover:text-[#F4F4F6]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-3.5 w-3.5 ${active ? "text-[#FF5722]" : "text-[#6E6E78]"}`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && item.count > 0 && (
                      <span className="font-mono text-[10px] text-[#6E6E78] tabular-nums">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-0.5 border-t border-[#2A2A30] pt-3">
              {settingsNav.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`vf-instant flex items-center justify-between rounded-[6px] px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                      active
                        ? "bg-[#1E1E22] text-[#F4F4F6] border border-[#2A2A30]"
                        : "text-[#A1A1AA] border border-transparent hover:bg-[#17171A] hover:text-[#F4F4F6]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-3.5 w-3.5 ${active ? "text-[#FF5722]" : "text-[#6E6E78]"}`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.badge && (
                      <span className="rounded-[4px] bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#10B981]">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </nav>

          <div className="flex flex-col gap-0.5 border-t border-[#2A2A30] px-2.5 pt-3 text-[11px] text-[#6E6E78]">
            <span className="font-mono text-[#A1A1AA]">VoiceFlow v0.4.0</span>
            <span className="tabular-nums">
              {installedStorageMb >= 1000
                ? `${(installedStorageMb / 1000).toFixed(1)} GB models on disk`
                : `${installedStorageMb} MB models on disk`}
            </span>
          </div>
        </aside>

        {/* Single Raised Workspace Canvas */}
        <main className="flex-1 min-w-0 rounded-[12px] border border-[#2A2A30] bg-[#17171A] overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] px-7 py-6">
          {activeView === "studio" && (
            <AudioStudio
              selectedDeviceId={selectedDeviceId}
              availableDevices={availableDevices}
              onSelectDevice={setSelectedDeviceId}
              isRecording={isRecording}
              volume={volume}
              isSilent={isSilent}
              error={error}
              onToggleDictation={handleToggleDictation}
              hardwareProfile={hardwareProfile}
              activeModel={activeModel}
              englishEnginePreference={englishEnginePreference}
              globalShortcut={globalShortcut}
              outputStyle={outputConfig.style}
              onNavigateHistory={() => setActiveView("history")}
              onNavigateEngines={() => setActiveView("speech")}
              onNavigateShortcut={() => setActiveView("system")}
              onNavigateOutput={() => setActiveView("output")}
              liveText={liveText}
              sessionState={sessionState}
              onClearText={() => setLiveText("")}
            />
          )}

          {activeView === "history" && <HistoryView />}

          {activeView === "output" && <OutputModesView />}

          {isSettingsView && (
            <SettingsView
              activeSection={activeView}
              autostartEnabled={autostartEnabled}
              onToggleAutostart={handleToggleAutostart}
              hardwareProfile={hardwareProfile}
              models={models}
              downloadProgressMap={downloadProgressMap}
              onDownloadModel={downloadModel}
              onDeleteModel={deleteModel}
              onSetActiveModel={setActiveModel}
              onOpenUpdateModal={() => triggerUpdateCheckRef.current?.()}
            />
          )}
        </main>
      </div>
    </div>
  );
}
