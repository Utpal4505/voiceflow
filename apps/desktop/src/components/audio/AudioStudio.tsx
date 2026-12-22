import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Keyboard,
  Mic,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Sparkles,
  Square,
} from "lucide-react";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ModelInfo, OutputStyle } from "@voiceflow/contracts";
import { trackMicrophoneSettingsOpened } from "../../lib/telemetry";
import WaveformBars from "../overlay/WaveformBars";
import { useHistoryStore, HistoryItem } from "../../stores/historyStore";
import { getShortcutDisplay } from "../../utils/platform";
import type { EnglishEnginePreference } from "../../stores/settingsStore";

interface Props {
  selectedDeviceId: string;
  availableDevices: Array<{ deviceId: string; label: string }>;
  onSelectDevice: (deviceId: string) => void;
  isRecording: boolean;
  volume: number;
  isSilent: boolean;
  error: string | null;
  onToggleDictation: () => void;
  hardwareProfile: unknown;
  activeModel?: ModelInfo;
  englishEnginePreference: EnglishEnginePreference;
  globalShortcut: string;
  outputStyle?: OutputStyle;
  onNavigateHistory?: () => void;
  onNavigateEngines?: () => void;
  onNavigateShortcut?: () => void;
  onNavigateOutput?: () => void;
  liveText?: string;
  sessionState?: string;
  onClearText?: () => void;
}

export default function AudioStudio({
  selectedDeviceId,
  availableDevices,
  onSelectDevice,
  isRecording,
  volume,
  isSilent,
  error,
  onToggleDictation,
  englishEnginePreference,
  globalShortcut,
  outputStyle = "polished",
  onNavigateHistory,
  onNavigateEngines,
  onNavigateShortcut,
  onNavigateOutput,
  liveText = "",
  sessionState = "idle",
  onClearText,
}: Props) {
  const { history } = useHistoryStore();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedPad, setCopiedPad] = useState(false);
  const shortcutInfo = getShortcutDisplay(globalShortcut);

  const recentItems = history.slice(0, 4);
  const volumePercent = Math.round(volume * 100);
  const wordCount = liveText.trim()
    ? liveText.trim().split(/\s+/).filter(Boolean).length
    : 0;

  async function handleCopyItem(item: HistoryItem) {
    try {
      await navigator.clipboard.writeText(item.text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  async function handleCopyPad() {
    if (!liveText.trim()) return;
    try {
      await navigator.clipboard.writeText(liveText);
      setCopiedPad(true);
      setTimeout(() => setCopiedPad(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  const styleLabel =
    outputStyle.charAt(0).toUpperCase() + outputStyle.slice(1);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 select-none">
      {/* Page Heading */}
      <div className="flex items-baseline justify-between border-b border-[#2A2A30] pb-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#F4F4F6]">Voice Studio</h1>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            Test local dictation here or press your global shortcut inside any app.
          </p>
        </div>
        <span className="font-mono text-xs text-[#6E6E78] tabular-nums">{wordCount} words</span>
      </div>

      {/* Primary Dictation Pad */}
      <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                isRecording
                  ? "bg-[#FF5722]"
                  : sessionState === "processing"
                  ? "bg-[#F59E0B]"
                  : "bg-[#10B981]"
              }`}
            />
            <span className="text-xs font-medium text-[#F4F4F6]">
              {isRecording
                ? "Listening"
                : sessionState === "processing"
                ? "Transcribing"
                : "Dictation pad"}
            </span>
          </div>

          {liveText && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyPad}
                className="flex items-center gap-1.5 rounded-[6px] border border-[#2A2A30] bg-[#111113] hover:border-[#3B3B44] px-2.5 py-1 text-xs text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer"
              >
                {copiedPad ? (
                  <>
                    <Check className="h-3 w-3 text-[#10B981]" />
                    <span className="text-[#10B981]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              {onClearText && (
                <button
                  type="button"
                  onClick={onClearText}
                  className="rounded-[6px] border border-[#2A2A30] bg-[#111113] hover:border-[#3B3B44] p-1.5 text-[#6E6E78] hover:text-[#F4F4F6] cursor-pointer"
                  title="Clear dictation pad"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Output Surface */}
        <div className="min-h-[150px] rounded-[6px] border border-[#2A2A30] bg-[#111113] p-3.5 flex flex-col justify-between gap-3">
          {liveText ? (
            <p className="text-sm text-[#F4F4F6] leading-relaxed whitespace-pre-wrap select-text">
              {liveText}
            </p>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center gap-1.5">
              <Mic className="h-5 w-5 text-[#6E6E78]" />
              <span className="text-xs font-medium text-[#A1A1AA]">
                {isRecording ? "Speak naturally" : "Ready for voice input"}
              </span>
              <span className="text-[11px] text-[#6E6E78]">
                Start below or trigger your global shortcut from another window.
              </span>
            </div>
          )}

          {/* Single Unified Acoustic Meter & Action Footer */}
          <div className="flex items-center justify-between gap-4 border-t border-[#2A2A30] pt-2.5">
            <div className="flex items-center gap-3">
              <WaveformBars volume={volume} isRecording={isRecording} barCount={12} />
              <span className="font-mono text-[11px] text-[#6E6E78] tabular-nums">
                {isRecording
                  ? isSilent
                    ? "No audio detected"
                    : `${volumePercent}%`
                  : "Standby 16 kHz"}
              </span>
            </div>

            <button
              type="button"
              onClick={onToggleDictation}
              className={`inline-flex items-center gap-2 rounded-[6px] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer ${
                isRecording
                  ? "bg-[#E64A19] hover:bg-[#D84315]"
                  : "bg-[#FF5722] hover:bg-[#E64A19]"
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="h-3 w-3 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Start dictation</span>
                </>
              )}
            </button>
          </div>
        </div>

        {error && (() => {
          const isPermissionError =
            error.toLowerCase().includes("permission") ||
            error.toLowerCase().includes("denied") ||
            error.toLowerCase().includes("system") ||
            error.toLowerCase().includes("notallowed");

          if (isPermissionError) {
            return (
              <div className="rounded-[6px] border border-red-500/35 bg-red-950/35 p-3.5 text-xs text-red-200 flex flex-col gap-2.5">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#F4F4F6]">Microphone access blocked</div>
                    <p className="mt-0.5 text-red-300/90">
                      Enable desktop microphone permissions in Windows Privacy Settings or check your physical mic mute key.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      trackMicrophoneSettingsOpened({ source: "main_window" });
                      invoke("open_microphone_settings");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#FF5722] hover:bg-[#E64A19] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open microphone settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleDictation}
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2A2A30] bg-[#111113] hover:border-[#3B3B44] px-3 py-1.5 text-xs font-medium text-[#F4F4F6] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div className="rounded-[6px] border border-red-500/30 bg-red-950/30 px-3 py-2 text-xs text-red-300 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          );
        })()}
      </div>

      {/* Consolidated Active Chain Inspector */}
      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-medium text-[#A1A1AA]">Active chain</h2>
        <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30]">
          {/* Microphone Selector Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs text-[#A1A1AA]">
              <Mic className="h-3.5 w-3.5 text-[#6E6E78]" />
              <span>Microphone</span>
            </div>
            <div className="relative min-w-[220px]">
              <select
                value={selectedDeviceId}
                onChange={(e) => onSelectDevice(e.target.value)}
                aria-label="Active microphone"
                className="w-full appearance-none rounded-[6px] border border-[#2A2A30] bg-[#111113] px-3 py-1.5 pr-8 text-xs text-[#F4F4F6] outline-none focus:border-[#FF5722] cursor-pointer"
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
              <Sliders className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 text-[#6E6E78]" />
            </div>
          </div>

          {/* Speech Engine Row */}
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs text-[#A1A1AA]">
              <Sparkles className="h-3.5 w-3.5 text-[#6E6E78]" />
              <span>Speech engine</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-[#F4F4F6]">
                {englishEnginePreference === "whisper"
                  ? "Whisper Small (185 MB)"
                  : "Moonshine v2 Streaming (165 MB)"}
              </span>
              {onNavigateEngines && (
                <button
                  type="button"
                  onClick={onNavigateEngines}
                  className="text-xs font-medium text-[#FF5722] hover:underline cursor-pointer"
                >
                  Change
                </button>
              )}
            </div>
          </div>

          {/* Output Style Row */}
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs text-[#A1A1AA]">
              <Sliders className="h-3.5 w-3.5 text-[#6E6E78]" />
              <span>Output cleanup</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-[#F4F4F6]">{styleLabel}</span>
              {onNavigateOutput && (
                <button
                  type="button"
                  onClick={onNavigateOutput}
                  className="text-xs font-medium text-[#FF5722] hover:underline cursor-pointer"
                >
                  Configure
                </button>
              )}
            </div>
          </div>

          {/* Global Shortcut Row */}
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs text-[#A1A1AA]">
              <Keyboard className="h-3.5 w-3.5 text-[#6E6E78]" />
              <span>Global shortcut</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                {shortcutInfo.parts.map((part, idx) => (
                  <span key={`${part}-${idx}`} className="inline-flex items-center gap-1">
                    {idx > 0 && <span className="text-[#6E6E78] text-xs">+</span>}
                    <kbd className="vf-keycap">{part}</kbd>
                  </span>
                ))}
              </div>
              {onNavigateShortcut && (
                <button
                  type="button"
                  onClick={onNavigateShortcut}
                  className="text-xs font-medium text-[#FF5722] hover:underline cursor-pointer"
                >
                  Change
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Recent Dictations */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium text-[#A1A1AA]">
            <Clock className="h-3.5 w-3.5 text-[#6E6E78]" />
            <span>Recent dictations</span>
          </div>
          {onNavigateHistory && (
            <button
              type="button"
              onClick={onNavigateHistory}
              className="text-xs font-medium text-[#FF5722] hover:underline cursor-pointer"
            >
              View all
            </button>
          )}
        </div>

        {recentItems.length === 0 ? (
          <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] py-6 text-center text-xs text-[#6E6E78]">
            No recent transcripts yet. Dictate above or anywhere on your desktop.
          </div>
        ) : (
          <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30]">
            {recentItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-4 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-[11px] text-[#6E6E78]">
                    <span className="font-mono tabular-nums">
                      {new Date(item.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span className="font-mono tabular-nums">{item.wordCount}w</span>
                    {item.appliedMode && item.appliedMode !== "Global" && (
                      <span className="rounded-[4px] border border-[#2A2A30] bg-[#111113] px-1.5 py-0.2 text-[10px] text-[#A1A1AA]">
                        {item.appliedMode}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[#F4F4F6] line-clamp-2 leading-relaxed">
                    {item.text}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyItem(item)}
                  className="rounded-[6px] border border-[#2A2A30] bg-[#111113] hover:border-[#3B3B44] p-1.5 text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer shrink-0"
                  title="Copy text"
                >
                  {copiedId === item.id ? (
                    <Check className="h-3 w-3 text-[#10B981]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
