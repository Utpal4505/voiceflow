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
import { Mic, Check, AlertCircle, Loader2, Globe, Search, Sparkles } from "lucide-react";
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
    category: "app" | "web" | "search";
  } | null>(null);

  const { addHistoryItem } = useHistoryStore();
  const { initDeviceListener, translateToEnglish, setTranslateToEnglish, autoPasteEnabled } =
    useSettingsStore();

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
            let category: "app" | "web" | "search" = "app";

            if (action.type === "OpenUrl") {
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
      const { translateToEnglish: isTranslateMode, autoPasteEnabled } = useSettingsStore.getState();

      // Add to local history log
      addHistoryItem({
        text: processedText,
        timestamp: Date.now(),
        durationMs: Date.now() - (startTimeRef.current || Date.now()),
        mode: isTranslateMode ? "translate" : "en",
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

    const { translateToEnglish, englishEnginePreference } = useSettingsStore.getState();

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
      translate: translateToEnglish,
      enginePreference: englishEnginePreference,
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
          isWakeWordRef.current = false;
          handleStartRecordingRef.current();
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
      {/* Floating Dynamic Capsule Pill (Uses exact VoiceFlow Design Token System) */}
      <div className="vf-hud-container w-full max-w-[464px] justify-between">
        {/* VoiceFlow Brand Mark / State Orb */}
        <div className="relative flex h-7 w-7 shrink-0 items-center justify-center">
          {executingAction ? (
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#8B5CF6] shadow-[0_0_15px_rgba(139,92,246,0.6)] animate-pulse">
              {executingAction.category === "search" ? (
                <Search className="h-3.5 w-3.5 text-white" />
              ) : executingAction.category === "web" ? (
                <Globe className="h-3.5 w-3.5 text-white" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-white" />
              )}
            </div>
          ) : sessionState === "recording" ? (
            <div className="vf-mic-badge">
              <span
                className="absolute -inset-1 rounded-full bg-[#FF5722]/50 blur-[3px] transition-opacity duration-150 animate-pulse"
                style={{ opacity: Math.max(0.3, volume * 1.8) }}
              />
              <Mic className="h-3.5 w-3.5 text-white relative z-10" />
            </div>
          ) : sessionState === "processing" ? (
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FF5722] shadow-[0_0_15px_rgba(255,87,34,0.6)]">
              <Loader2 className="h-3.5 w-3.5 text-white animate-spin" />
            </div>
          ) : sessionState === "done" ? (
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#10B981] shadow-[0_0_15px_rgba(16,185,129,0.5)]">
              <Check className="h-3.5 w-3.5 text-white stroke-[3]" />
            </div>
          ) : sessionState === "error" ? (
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-red-600 shadow-[0_0_15px_rgba(239,68,68,0.5)]">
              <AlertCircle className="h-3.5 w-3.5 text-white" />
            </div>
          ) : (
            <VoiceFlowLogo className="h-6 w-6 rounded-lg shadow-sm" />
          )}
        </div>

        {/* Dynamic Waveform & Live Text Display */}
        <div className="flex flex-1 items-center gap-3 px-2 overflow-hidden">
          {sessionState === "recording" && (
            <div className="shrink-0">
              <WaveformBars volume={volume} isRecording={isRecording} barCount={12} accent="coral" />
            </div>
          )}

          <div className="flex flex-1 items-center truncate">
            <span className="truncate text-xs font-medium tracking-tight">
              {countdownSeconds !== null ? (
                <span className="text-amber-300 font-semibold animate-pulse">
                  Pausing… submitting in {countdownSeconds}s (speak to continue)
                </span>
              ) : executingAction ? (
                <span className="text-[#C4B5FD] font-semibold animate-pulse">
                  {executingAction.label}
                </span>
              ) : sessionState === "processing" ? (
                <span className="text-[#FF8A65] font-semibold">
                  {translateToEnglish ? "Translating to English…" : "Transcribing…"}
                </span>
              ) : sessionState === "done" ? (
                <span className="text-[#10B981] font-semibold">
                  {transcript?.text
                    ? `${autoPasteEnabled ? "Inserting" : "Copied"}: "${transcript.text}"`
                    : "Done!"}
                </span>
              ) : sessionState === "error" || sessionError || audioError ? (
                <button
                  type="button"
                  onClick={() => {
                    trackMicrophoneSettingsOpened({ source: "overlay" });
                    invoke("open_microphone_settings").catch(() => {});
                  }}
                  className="text-red-400 hover:text-red-300 underline underline-offset-2 cursor-pointer flex items-center gap-1"
                  title="Click to open Windows Microphone Settings"
                >
                  {audioError?.toLowerCase().includes("permission")
                    ? "Mic blocked: Click to open Windows Settings"
                    : sessionError || audioError || "Engine error"}
                </button>
              ) : transcript?.text ? (
                <span className="text-white font-medium">{transcript.text}</span>
              ) : isSilent ? (
                <span className="text-amber-400">⚠️ No sound — check mic</span>
              ) : !isConnected ? (
                <span className="text-amber-400">Connecting engine…</span>
              ) : (
                <span className="text-slate-300">Listening to voice…</span>
              )}
            </span>
          </div>
        </div>

        {/* Tactile Keycap Actions & Language Mode */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setTranslateToEnglish(!translateToEnglish)}
            className={`rounded px-2 py-0.5 text-[10px] font-mono font-semibold transition cursor-pointer flex items-center gap-1 ${
              translateToEnglish
                ? "bg-purple-500/25 border border-purple-500/40 text-purple-200 hover:bg-purple-500/35 shadow-sm"
                : "bg-white/[0.06] border border-white/[0.1] text-slate-300 hover:bg-white/[0.1]"
            }`}
            title={
              translateToEnglish
                ? "Universal Translation Mode Active: Speak in Hindi, Telugu, Tamil, etc. -> Types clean English (Whisper Multilingual). Click to switch to Direct English Dictation."
                : "English Dictation Active (Moonshine Streaming). Click to switch to Universal Translation (Any Language -> English via Whisper)."
            }
          >
            {translateToEnglish ? (
              <>
                <Globe className="h-2.5 w-2.5 text-purple-300" />
                <span>TR→EN</span>
              </>
            ) : (
              <span>EN</span>
            )}
          </button>

          {sessionState === "recording" && (
            <>
              <button
                onClick={handleSubmit}
                className="vf-keycap cursor-pointer flex items-center gap-1 hover:border-white/30"
                title="Finish & Insert (Enter)"
              >
                <span>Enter</span>
                <span className="font-mono text-[10px] text-slate-300">↵</span>
              </button>
              <button
                onClick={handleClose}
                className="rounded-md border border-white/10 bg-transparent hover:bg-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-400 hover:text-white transition cursor-pointer active:scale-95"
                title="Cancel (Esc)"
              >
                Esc
              </button>
            </>
          )}

          {sessionState === "done" && (
            <button
              onClick={() => transcript?.text && handleInsert(transcript.text)}
              className="rounded-md bg-[#10B981] hover:bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white shadow-md shadow-emerald-500/30 transition cursor-pointer active:scale-95"
            >
              Insert ↵
            </button>
          )}

          {sessionState === "error" && (
            <button
              onClick={handleStartRecording}
              className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-md shadow-red-500/30 transition hover:bg-red-500 cursor-pointer active:scale-95"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
