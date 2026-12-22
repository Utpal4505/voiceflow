import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { writeText as writeClipboardText } from "@tauri-apps/plugin-clipboard-manager";
import { useEffect, useRef, useCallback, useState } from "react";
import WaveformBars from "../components/overlay/WaveformBars";
import { useAudio } from "../hooks/useAudio";
import { useWebSocket } from "../hooks/useWebSocket";
import { useHistoryStore } from "../stores/historyStore";
import { useSettingsStore } from "../stores/settingsStore";
import VoiceFlowLogo from "../components/common/VoiceFlowLogo";
import { Mic, Check, AlertCircle, Loader2, Globe, Lock, Search, Sparkles } from "lucide-react";
import { AppContextCategory } from "@voiceflow/contracts";
import {
  trackSpeechStarted,
  trackSpeechPassed,
  trackSpeechFailed,
  trackInsertionFailed,
  trackMicrophoneSettingsOpened,
  SpeechSource,
} from "../lib/telemetry";

const MAX_RECORDING_MS = 180_000;

export default function OverlayWindow() {
  const currentSessionIdRef = useRef<string | null>(null);
  const startTimeRef = useRef<number>(0);
  const hasInsertedRef = useRef(false);
  const isWakeWordRef = useRef(false);
  const [executingAction, setExecutingAction] = useState<{
    label: string;
    category: "app" | "web" | "search" | "system";
  } | null>(null);
  const [activeModeLabel, setActiveModeLabel] = useState<string | null>(null);
  const [previewPosition, setPreviewPosition] = useState<string | null>(null);

  const { addHistoryItem } = useHistoryStore();
  const { initDeviceListener, autoPasteEnabled } = useSettingsStore();

  useEffect(() => {
    const unlisten = initDeviceListener();
    return () => unlisten();
  }, [initDeviceListener]);

  const {
    isConnected,
    sessionState,
    transcript,
    sessionError,
    startSession,
    sendAudioChunk,
    stopSession,
    cancelSession,
    resetSession,
  } = useWebSocket();

  const sessionStateRef = useRef(sessionState);
  sessionStateRef.current = sessionState;

  useEffect(() => {
    console.log("[Overlay] Component mounted");
    return () => console.log("[Overlay] Component unmounted");
  }, []);

  const handleAudioChunkRef = useRef<(chunk: ArrayBuffer, seq: number, chunkVol?: number) => void>(() => {});
  const handleSubmitRef = useRef<() => void>(() => {});
  const prerollBufferRef = useRef<ArrayBuffer | null>(null);
  const seqOffsetRef = useRef<number>(0);
  const hasSpokenRef = useRef<boolean>(false);
  const lastVoiceTimeRef = useRef<number>(0);
  const lastTranscriptLenRef = useRef<number>(0);
  const transcriptRef = useRef(transcript);
  transcriptRef.current = transcript;
  const volumeRef = useRef<number>(0);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);

  const onChunkCallback = useCallback((chunk: ArrayBuffer, seq: number, chunkVol?: number) => {
    if (chunkVol !== undefined) {
      volumeRef.current = chunkVol;
    }
    handleAudioChunkRef.current(chunk, seq, chunkVol);

    if (Date.now() - startTimeRef.current > MAX_RECORDING_MS) {
      console.warn("[Overlay] Max recording limit reached, submitting...");
      handleSubmitRef.current();
    }
  }, []);

  const { isRecording, volume, isSilent, error: audioError, startRecording, stopRecording } =
    useAudio(onChunkCallback);
  volumeRef.current = volume;

  // Adaptive Silence Auto-Submit Monitor
  // Fast-track 750ms for commands ("open VS Code"), forgiving 2200ms with visual countdown for dictation
  useEffect(() => {
    if (sessionState !== "recording") {
      hasSpokenRef.current = false;
      lastVoiceTimeRef.current = 0;
      lastTranscriptLenRef.current = 0;
      setCountdownSeconds(null);
      return;
    }

    const timer = setInterval(() => {
      const currentVol = volumeRef.current;
      const currentText = (transcriptRef.current?.text || "").trim();
      const lowerText = currentText.toLowerCase();

      // Check if user is vocalizing: volume >= 0.038 indicates active human vocalization
      const isVoiceActive = currentVol >= 0.038;
      // Also check if new words just arrived from backend
      const hasNewWords = currentText.length > lastTranscriptLenRef.current;
      if (hasNewWords) {
        lastTranscriptLenRef.current = currentText.length;
      }

      // Detect initial speech onset (user has begun speaking)
      if (isVoiceActive || currentText.length > 0) {
        if (!hasSpokenRef.current) {
          hasSpokenRef.current = true;
          lastVoiceTimeRef.current = Date.now();
          console.log(
            `[SilenceMonitor] Speech onset detected (vol: ${currentVol.toFixed(3)}, text: "${currentText}")`
          );
        }
      }

      if (isVoiceActive || hasNewWords) {
        // User is actively speaking: refresh voice timestamp and clear any countdown
        lastVoiceTimeRef.current = Date.now();
        setCountdownSeconds(null);
        return;
      }

      // If user has spoken and is now in silence:
      if (hasSpokenRef.current && lastVoiceTimeRef.current > 0) {
        const silenceMs = Date.now() - lastVoiceTimeRef.current;

        const isCommand =
          lowerText.startsWith("open ") ||
          lowerText.startsWith("launch ") ||
          lowerText.startsWith("start ") ||
          lowerText.startsWith("search ") ||
          lowerText.startsWith("google ") ||
          lowerText.startsWith("youtube ");

        // Commands: 750ms silence window for instant execution without pressing Enter
        // Dictation: user-configurable pause timeout (default 2200ms)
        const { autoSubmitDelayMs } = useSettingsStore.getState();
        const silenceLimitMs = isCommand ? 750 : autoSubmitDelayMs;
        const countdownTriggerMs = Math.min(1200, Math.round(silenceLimitMs * 0.55));

        // Visual Countdown during dictation thinking pause
        if (!isCommand && silenceMs >= countdownTriggerMs && silenceMs < silenceLimitMs) {
          const remainingSec = Math.max(1, Math.ceil((silenceLimitMs - silenceMs) / 1000));
          setCountdownSeconds(remainingSec);
        } else {
          setCountdownSeconds(null);
        }

        if (silenceMs >= silenceLimitMs) {
          console.log(
            `[SilenceMonitor] Auto-submit triggered on silence (${silenceMs}ms, isCommand: ${isCommand})`
          );
          hasSpokenRef.current = false;
          lastVoiceTimeRef.current = 0;
          lastTranscriptLenRef.current = 0;
          setCountdownSeconds(null);
          handleSubmitRef.current();
        }
      }
    }, 75);

    return () => clearInterval(timer);
  }, [sessionState]);

  const handleAudioChunk = useCallback(
    (chunk: ArrayBuffer, seq: number, chunkVol?: number) => {
      if (chunkVol !== undefined) {
        volumeRef.current = chunkVol;
      }
      if (currentSessionIdRef.current && isConnected) {
        sendAudioChunk(currentSessionIdRef.current, seq + seqOffsetRef.current, chunk);
      }
    },
    [isConnected, sendAudioChunk]
  );
  handleAudioChunkRef.current = handleAudioChunk;

  const cleanupState = useCallback(() => {
    stopRecording();
    const sessionId = currentSessionIdRef.current;
    if (sessionId) {
      cancelSession(sessionId);
      currentSessionIdRef.current = null;
    }
    prerollBufferRef.current = null;
    seqOffsetRef.current = 0;
    hasInsertedRef.current = false;
    hasSpokenRef.current = false;
    lastVoiceTimeRef.current = 0;
    lastTranscriptLenRef.current = 0;
    setCountdownSeconds(null);
    setExecutingAction(null);
    setActiveModeLabel(null);
    setPreviewPosition(null);
  }, [cancelSession, stopRecording]);

  const cleanupStateRef = useRef(cleanupState);
  cleanupStateRef.current = cleanupState;

  const handleClose = useCallback(() => {
    console.log("[Overlay] handleClose called, current session:", currentSessionIdRef.current);
    cleanupState();
    invoke("hide_overlay")
      .then(() => console.log("[Overlay] hide_overlay invoke succeeded"))
      .catch((err) => console.error("[Overlay] hide_overlay invoke error:", err));
  }, [cleanupState]);

  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  const handleInsert = useCallback(
    async (textToInsert: string) => {
      console.log("[Overlay] handleInsert called with:", textToInsert, "hasInserted:", hasInsertedRef.current);
      if (hasInsertedRef.current || !textToInsert) return;

      const processedText = textToInsert.trim();
      if (!processedText) return;

      // Smart Voice Action Interception (App Launcher / Web Search / Domain Open)
      const { voiceActionsEnabled } = useSettingsStore.getState();
      if (voiceActionsEnabled) {
        try {
          const action = await invoke<{ type: string; payload: any } | null>("parse_voice_action", {
            text: processedText,
          });

          if (action) {
            console.log("[Overlay] Intercepted Smart Voice Action:", action);
            hasInsertedRef.current = true;

            let label = "Executing action…";
            let category: "app" | "web" | "search" | "system" = "app";

            if (action.type === "LockScreen") {
              label = "Locking screen…";
              category = "system";
            } else if (action.type === "OpenUrl") {
              label = `Opening ${action.payload.domain}…`;
              category = "web";
            } else if (action.type === "SearchWeb") {
              label = `Searching ${action.payload.provider}: "${action.payload.query}"…`;
              category = "search";
            } else if (action.type === "LaunchApp") {
              label = `Launching ${action.payload.display_name}…`;
              category = "app";
            }

            setExecutingAction({ label, category });

            if (action.type === "LockScreen") {
              setTimeout(async () => {
                handleClose();
                await invoke("execute_voice_action", { action }).catch(() => {});
              }, 250);
              return;
            }

            // Execute action natively via Rust
            await invoke("execute_voice_action", { action });

            // Allow brief visual feedback, then cleanly close overlay without typing text
            setTimeout(() => {
              setExecutingAction(null);
              handleClose();
            }, 850);
            return;
          }
        } catch (actionErr) {
          console.warn("[Overlay] Voice action parser check error:", actionErr);
        }
      }

      hasInsertedRef.current = true;
      const { autoPasteEnabled } = useSettingsStore.getState();

      // Add to local history log
      addHistoryItem({
        text: processedText,
        rawText: transcript?.rawText,
        appliedMode: transcript?.appliedMode,
        timestamp: Date.now(),
        durationMs: Date.now() - (startTimeRef.current || Date.now()),
        mode: "en",
        modelId: transcript?.metrics?.modelId,
      });

      const totalLatencyMs = Date.now() - (startTimeRef.current || Date.now());
      const wordCount = processedText.trim().split(/\s+/).filter(Boolean).length;
      const audioDurationSec = transcript?.metrics?.audioDurationMs
        ? transcript.metrics.audioDurationMs / 1000
        : totalLatencyMs / 1000;

      const source: SpeechSource = isWakeWordRef.current ? "overlay_wake_word" : "overlay_shortcut";
      try {
        if (autoPasteEnabled) {
          console.log("[Overlay] Invoking Tauri 'insert_text' command...");
          await invoke("insert_text", { text: processedText });
          console.log("[Overlay] 'insert_text' invocation resolved successfully");
        } else {
          console.log("[Overlay] Copy-only mode enabled: writing transcript to clipboard...");
          try {
            await writeClipboardText(processedText);
          } catch {
            await navigator.clipboard.writeText(processedText);
          }
          await invoke("hide_overlay").catch(() => {});
        }

        // Telemetry: Record successful dictation metrics (Passed)
        trackSpeechPassed({
          sessionId: currentSessionIdRef.current || undefined,
          source,
          audioDurationSec,
          wordCount,
          totalLatencyMs,
          rtf: transcript?.metrics?.rtf,
          modelId: transcript?.metrics?.modelId,
          engineTier: transcript?.metrics?.engineTier,
        });
      } catch (err) {
        console.error("[Overlay] 'insert_text' invocation failed:", err);
        trackSpeechFailed({
          sessionId: currentSessionIdRef.current || undefined,
          source,
          stage: "insertion",
          reason: "insert_text_failed",
          errorMessage: err instanceof Error ? err.message : String(err),
          durationMs: totalLatencyMs,
        });
        trackInsertionFailed({
          reason: err instanceof Error ? err.message : String(err),
          durationMs: totalLatencyMs,
        });
      } finally {
        console.log("[Overlay] handleInsert cleanup: stopping recording and resetting session");
        stopRecording();
        const sessionId = currentSessionIdRef.current;
        if (sessionId) {
          resetSession(sessionId);
          currentSessionIdRef.current = null;
        }
        hasInsertedRef.current = false;
      }
    },
    [addHistoryItem, resetSession, stopRecording, handleClose]
  );

  const handleSubmit = useCallback(() => {
    console.log("[Overlay] handleSubmit called, sessionState:", sessionStateRef.current);
    if (sessionStateRef.current === "recording" && currentSessionIdRef.current) {
      console.log("[Overlay] Stopping recording and submitting to backend for transcription...");
      stopSession(currentSessionIdRef.current);
      stopRecording();
    } else if (sessionStateRef.current === "done" && transcript?.text) {
      console.log("[Overlay] In done state, proceeding to insert text immediately");
      handleInsert(transcript.text);
    }
  }, [stopSession, transcript, handleInsert, stopRecording]);
  handleSubmitRef.current = handleSubmit;

  const handleStartRecording = useCallback(async () => {
    const sessionId = crypto.randomUUID();
    console.log("[Overlay] handleStartRecording initiated with sessionId:", sessionId);
    currentSessionIdRef.current = sessionId;
    startTimeRef.current = Date.now();
    hasInsertedRef.current = false;
    hasSpokenRef.current = false;
    lastVoiceTimeRef.current = 0;
    lastTranscriptLenRef.current = 0;
    setCountdownSeconds(null);

    const {
      englishEnginePreference,
      outputConfig,
      appModeRules,
    } = useSettingsStore.getState();

    let appContext: { appName: string; windowTitle: string; category: AppContextCategory } = {
      appName: "Application",
      windowTitle: "",
      category: "default",
    };

    try {
      const ctx = await invoke<{ app_name: string; window_title: string; category: string }>(
        "get_active_context"
      );
      if (ctx?.category) {
        const validCategory: AppContextCategory =
          ctx.category === "developer" ||
          ctx.category === "browser" ||
          ctx.category === "notes" ||
          ctx.category === "chat"
            ? ctx.category
            : "default";
        appContext = {
          appName: ctx.app_name || "Application",
          windowTitle: ctx.window_title || "",
          category: validCategory,
        };
        const matchedRule = appModeRules.find(
          (r) => r.enabled && r.category === validCategory
        );
        setActiveModeLabel(matchedRule ? matchedRule.label : null);
      }
    } catch {
      setActiveModeLabel(null);
    }

    const source: SpeechSource = isWakeWordRef.current ? "overlay_wake_word" : "overlay_shortcut";
    trackSpeechStarted({
      sessionId,
      source,
    });

    const started = await startRecording();
    if (!started) {
      console.warn("[Overlay] Microphone recording failed to start, aborting session");
      trackSpeechFailed({
        sessionId,
        source,
        stage: "mic_permission",
        reason: "mic_acquisition_failed",
        errorMessage: audioError || "Microphone stream failed to initialize",
        durationMs: 0,
      });
      currentSessionIdRef.current = null;
      return;
    }

    startSession(sessionId, {
      enginePreference: englishEnginePreference,
      outputConfig,
      appContext,
      appModeRules,
    });

    // Pillar 1: One-Breath Seamless Dictation - flush trailing pre-roll PCM audio chunk #0
    try {
      let preroll = prerollBufferRef.current;
      if (!preroll) {
        const pcmBytes = await invoke<number[] | null>("get_wake_word_preroll_audio");
        if (pcmBytes && pcmBytes.length > 0) {
          preroll = new Uint8Array(pcmBytes).buffer;
        }
      }

      if (preroll && isConnected) {
        console.log(
          "[Overlay] Streaming one-breath pre-roll audio chunk (seq #0) to backend...",
          preroll.byteLength,
          "bytes"
        );
        sendAudioChunk(sessionId, 0, preroll);
        prerollBufferRef.current = null;
        seqOffsetRef.current = 1;
      } else {
        seqOffsetRef.current = 0;
      }
    } catch (err) {
      console.warn("[Overlay] Pre-roll audio check completed (none or error):", err);
      seqOffsetRef.current = 0;
    }
  }, [startSession, isConnected, sendAudioChunk, startRecording]);

  const handleStartRecordingRef = useRef(handleStartRecording);
  handleStartRecordingRef.current = handleStartRecording;

  // Auto-insert transcript when done
  useEffect(() => {
    console.log("[Overlay] sessionState changed ->", sessionState, "transcript:", transcript?.text);
    if (sessionState === "done") {
      if (transcript?.text && !hasInsertedRef.current) {
        console.log("[Overlay] Transcription done, scheduling auto-insert in 150ms...");
        const timer = setTimeout(() => {
          handleInsert(transcript.text);
        }, 150);
        return () => clearTimeout(timer);
      } else if (!transcript?.text) {
        console.log("[Overlay] Transcription done with empty text, auto-closing in 1000ms...");
        const timer = setTimeout(() => {
          handleClose();
        }, 1000);
        return () => clearTimeout(timer);
      }
    } else if (sessionState === "error" && currentSessionIdRef.current) {
      const source: SpeechSource = isWakeWordRef.current ? "overlay_wake_word" : "overlay_shortcut";
      trackSpeechFailed({
        sessionId: currentSessionIdRef.current,
        source,
        stage: "transcription",
        reason: "engine_session_error",
        errorMessage: sessionError || "Engine session error",
        durationMs: Date.now() - (startTimeRef.current || Date.now()),
      });
    }
  }, [sessionState, transcript, handleInsert, handleClose]);

  // Keyboard shortcut listener within overlay window
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      console.log("[Overlay] DOM KeyDown:", e.key);
      if (e.key === "Escape") {
        handleCloseRef.current();
      } else if (e.key === "Enter") {
        handleSubmitRef.current();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Tauri global overlay event listeners (Ctrl+Space triggers)
  useEffect(() => {
    let unlistenShow: (() => void) | undefined;
    let unlistenToggle: (() => void) | undefined;
    let unlistenSubmit: (() => void) | undefined;
    let unlistenHide: (() => void) | undefined;
    let unlistenWakeWord: (() => void) | undefined;
    let unlistenPreview: (() => void) | undefined;

    async function registerTauriEvents() {
      try {
        unlistenWakeWord = await listen<string>("wake-word:triggered", async (event) => {
          console.log("[Overlay] Wake word triggered by Rust listener:", event.payload);
          isWakeWordRef.current = true;
          try {
            const preroll = await invoke<number[] | null>("get_wake_word_preroll_audio");
            if (preroll && preroll.length > 0) {
              prerollBufferRef.current = new Uint8Array(preroll).buffer;
              console.log("[Overlay] Captured pre-roll audio buffer:", prerollBufferRef.current.byteLength, "bytes");
            }
          } catch (err) {
            console.warn("[Overlay] Failed to fetch one-breath pre-roll audio:", err);
          }
        });

        unlistenShow = await listen("overlay:show", () => {
          console.log("[Overlay] Event received: overlay:show");
          setPreviewPosition(null);
          isWakeWordRef.current = false;
          handleStartRecordingRef.current();
        });

        unlistenPreview = await listen<string>("overlay:preview", (event) => {
          setPreviewPosition(event.payload || "bottom-center");
        });

        unlistenSubmit = await listen("overlay:submit", () => {
          console.log("[Overlay] Event received: overlay:submit");
          handleSubmitRef.current();
        });

        unlistenToggle = await listen("overlay:toggle", () => {
          console.log("[Overlay] Event received: overlay:toggle, state:", sessionStateRef.current);
          if (sessionStateRef.current === "recording") {
            handleSubmitRef.current();
          } else {
            handleCloseRef.current();
          }
        });

        unlistenHide = await listen("overlay:hide", () => {
          console.log("[Overlay] Event received: overlay:hide (cleaning up local state)");
          cleanupStateRef.current();
        });
        console.log("[Overlay] Tauri event listeners successfully attached");
      } catch (err) {
        console.warn("[Overlay] Failed to register Tauri listeners (running in browser?):", err);
      }
    }

    registerTauriEvents();

    return () => {
      unlistenWakeWord?.();
      unlistenShow?.();
      unlistenPreview?.();
      unlistenSubmit?.();
      unlistenToggle?.();
      unlistenHide?.();
    };
  }, []);

  return (
    <div
      style={{ backgroundColor: "transparent" }}
      className="flex h-screen w-screen items-center justify-center p-2 select-none font-sans overflow-hidden bg-transparent"
    >
      {/* Lightweight Zero-Blur Floating Capsule Pill */}
      <div className="vf-hud-container w-full max-w-[420px] justify-between">
        {/* VoiceFlow Brand Mark / State Orb */}
        <div className="relative flex h-6.5 w-6.5 shrink-0 items-center justify-center">
          {executingAction ? (
            <div className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-[#6366F1]">
              {executingAction.category === "search" ? (
                <Search className="h-3.5 w-3.5 text-white" />
              ) : executingAction.category === "web" ? (
                <Globe className="h-3.5 w-3.5 text-white" />
              ) : executingAction.category === "system" ? (
                <Lock className="h-3.5 w-3.5 text-white" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-white" />
              )}
            </div>
          ) : sessionState === "recording" ? (
            <div className="vf-mic-badge">
              <Mic className="h-3.5 w-3.5 text-white" />
            </div>
          ) : sessionState === "processing" ? (
            <div className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-[#FF5722]">
              <Loader2 className="h-3.5 w-3.5 text-white animate-spin" />
            </div>
          ) : sessionState === "done" ? (
            <div className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-[#10B981]">
              <Check className="h-3.5 w-3.5 text-white stroke-[3]" />
            </div>
          ) : sessionState === "error" ? (
            <div className="flex h-6.5 w-6.5 items-center justify-center rounded-full bg-red-600">
              <AlertCircle className="h-3.5 w-3.5 text-white" />
            </div>
          ) : (
            <VoiceFlowLogo className="h-6 w-6 rounded-[6px]" />
          )}
        </div>

        {/* Dynamic Waveform & Live Text Display */}
        <div className="flex flex-1 items-center gap-2.5 px-1 overflow-hidden">
          {sessionState === "recording" && (
            <div className="shrink-0">
              <WaveformBars volume={volume} isRecording={isRecording} barCount={12} accent="coral" />
            </div>
          )}

          <div className="flex flex-1 items-center gap-2 truncate">
            <span className="truncate text-xs font-medium tracking-tight">
              {countdownSeconds !== null ? (
                <span className="text-[#F59E0B] font-semibold">
                  Submitting in {countdownSeconds}s
                </span>
              ) : executingAction ? (
                <span className="text-[#A5B4FC] font-semibold">
                  {executingAction.label}
                </span>
              ) : sessionState === "processing" ? (
                <span className="text-[#FF7A50] font-semibold">Transcribing…</span>
              ) : sessionState === "done" ? (
                <span className="text-[#10B981] font-semibold">
                  {transcript?.text
                    ? `${autoPasteEnabled ? "Inserting" : "Copied"}: "${transcript.text}"`
                    : "Done"}
                </span>
              ) : sessionState === "error" || sessionError || audioError ? (
                <button
                  type="button"
                  onClick={() => {
                    trackMicrophoneSettingsOpened({ source: "overlay" });
                    invoke("open_microphone_settings").catch(() => {});
                  }}
                  className="text-red-400 hover:text-red-300 underline underline-offset-2 cursor-pointer"
                  title="Open microphone settings"
                >
                  {audioError?.toLowerCase().includes("permission")
                    ? "Mic blocked: Open Settings"
                    : sessionError || audioError || "Engine error"}
                </button>
              ) : previewPosition ? (
                <span className="text-[#F4F4F6] font-medium">
                  Position preview ·{" "}
                  {previewPosition === "top-center"
                    ? "Top Center"
                    : previewPosition === "center"
                    ? "Center"
                    : "Bottom Center"}
                </span>
              ) : transcript?.text ? (
                <span className="text-[#F4F4F6] font-medium">{transcript.text}</span>
              ) : isSilent ? (
                <span className="text-[#F59E0B]">No sound detected</span>
              ) : !isConnected ? (
                <span className="text-[#F59E0B]">Connecting engine…</span>
              ) : (
                <span className="text-[#A1A1AA]">
                  {activeModeLabel ? `Listening (${activeModeLabel})…` : "Listening…"}
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Tactile Keycap Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {sessionState === "recording" && (
            <>
              <button
                onClick={handleSubmit}
                className="vf-keycap cursor-pointer flex items-center gap-1 hover:border-[#3B3B44]"
                title="Finish & Insert (Enter)"
              >
                <span>Enter</span>
                <span className="font-mono text-[10px] text-[#A1A1AA]">↵</span>
              </button>
              <button
                onClick={handleClose}
                className="rounded-[6px] border border-[#2A2A30] bg-transparent hover:bg-[#1E1E22] px-2 py-0.5 text-[11px] font-medium text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer"
                title="Cancel (Esc)"
              >
                Esc
              </button>
            </>
          )}

          {sessionState === "done" && (
            <button
              onClick={() => transcript?.text && handleInsert(transcript.text)}
              className="rounded-[6px] bg-[#10B981] hover:bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white cursor-pointer"
            >
              Insert ↵
            </button>
          )}

          {sessionState === "error" && (
            <button
              onClick={handleStartRecording}
              className="rounded-[6px] bg-red-600 hover:bg-red-500 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
