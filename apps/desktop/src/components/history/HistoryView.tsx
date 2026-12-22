import { useMemo, useState } from "react";
import { Check, Copy, Download, FileText, Search, Trash2, X } from "lucide-react";
import { HistoryItem, useHistoryStore } from "../../stores/historyStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { getShortcutDisplay } from "../../utils/platform";

function getDayKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function formatDayHeading(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86_400_000);

  if (dayDiff === 0) return "Today";
  if (dayDiff === 1) return "Yesterday";
  return date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function HistoryView() {
  const { history, removeHistoryItem, clearHistory } = useHistoryStore();
  const autoPasteEnabled = useSettingsStore((s) => s.autoPasteEnabled);
  const globalShortcut = useSettingsStore((s) => s.globalShortcut);
  const [searchTerm, setSearchTerm] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [rawVisibleIds, setRawVisibleIds] = useState<Set<string>>(() => new Set());
  const [confirmingClear, setConfirmingClear] = useState(false);
  const shortcutInfo = getShortcutDisplay(globalShortcut);

  const totalWords = useMemo(
    () => history.reduce((sum, item) => sum + (item.wordCount || 0), 0),
    [history]
  );

  const filteredHistory = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return history.filter((item) => {
      if (!query) return true;
      return (
        item.text.toLowerCase().includes(query) ||
        (item.rawText?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [history, searchTerm]);

  const groupedDays = useMemo(() => {
    const groups: Array<{ key: string; label: string; items: HistoryItem[] }> = [];
    const indexMap = new Map<string, number>();

    for (const item of filteredHistory) {
      const key = getDayKey(item.timestamp);
      const existingIdx = indexMap.get(key);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(item);
      } else {
        indexMap.set(key, groups.length);
        groups.push({
          key,
          label: formatDayHeading(item.timestamp),
          items: [item],
        });
      }
    }

    return groups;
  }, [filteredHistory]);

  async function handleCopy(item: HistoryItem) {
    const showRaw = rawVisibleIds.has(item.id) && item.rawText;
    const text = showRaw ? item.rawText! : item.text;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  function toggleSetItem(
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleExportTxt() {
    if (filteredHistory.length === 0) return;
    const lines = filteredHistory.map((item) => {
      const dateStr = new Date(item.timestamp).toLocaleString();
      return `[${dateStr}]\n${item.text}\n`;
    });
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `voiceflow-history-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-8 select-none">
      {/* Header & Actions */}
      <div className="flex flex-col gap-4 border-b border-[#2A2A30] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[#F4F4F6]">History</h1>
            <p className="mt-0.5 text-xs text-[#A1A1AA]">
              {history.length === 0
                ? "Your recent dictations stay stored locally on this device."
                : `${history.length} ${history.length === 1 ? "entry" : "entries"} saved locally (${totalWords.toLocaleString()} words)${
                    autoPasteEnabled ? "" : " — Copy-only mode active"
                  }`}
            </p>
          </div>

          {history.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportTxt}
                disabled={filteredHistory.length === 0}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2A2A30] bg-[#1E1E22] hover:border-[#3B3B44] disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-[#F4F4F6] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-[#A1A1AA]" />
                <span>Export .txt</span>
              </button>

              {confirmingClear ? (
                <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-red-500/40 bg-red-500/10 px-2 py-1">
                  <span className="px-1 text-xs font-medium text-red-200">Clear all?</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearHistory();
                      setConfirmingClear(false);
                    }}
                    className="rounded-[4px] bg-red-500 hover:bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Delete all
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="rounded-[4px] px-2 py-0.5 text-xs text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingClear(true)}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-red-500/25 bg-red-500/[0.08] hover:bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear history</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#6E6E78]" />
          <input
            type="text"
            placeholder="Search past dictations..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-[6px] border border-[#2A2A30] bg-[#111113] pl-9 pr-8 py-2 text-xs text-[#F4F4F6] placeholder-[#6E6E78] outline-none focus:border-[#FF5722]"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#6E6E78] hover:text-[#F4F4F6] cursor-pointer"
              title="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Day-Grouped Timeline */}
      {filteredHistory.length === 0 ? (
        <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] p-12 text-center flex flex-col items-center justify-center gap-2">
          <FileText className="h-6 w-6 text-[#6E6E78]" />
          <span className="text-sm font-medium text-[#F4F4F6]">
            {searchTerm ? "No matching transcripts" : "No dictations recorded yet"}
          </span>
          <p className="text-xs text-[#A1A1AA] max-w-sm flex items-center justify-center gap-1.5 mt-1">
            {searchTerm ? (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="text-[#FF5722] hover:underline font-medium cursor-pointer"
              >
                Clear search
              </button>
            ) : (
              <>
                <span>Press</span>
                {shortcutInfo.parts.map((part, idx) => (
                  <span key={`${part}-${idx}`} className="inline-flex items-center gap-1">
                    {idx > 0 && <span className="text-[#6E6E78] font-bold">+</span>}
                    <kbd className="vf-keycap">{part}</kbd>
                  </span>
                ))}
                <span>anywhere to start voice typing.</span>
              </>
            )}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {groupedDays.map((group) => (
            <section key={group.key} className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-xs font-medium text-[#A1A1AA]">{group.label}</h2>
                <span className="font-mono text-[11px] text-[#6E6E78] tabular-nums">
                  {group.items.length} {group.items.length === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30] overflow-hidden">
                {group.items.map((item) => {
                  const hasRawDiff = Boolean(item.rawText && item.rawText.trim() !== item.text.trim());
                  const showingRaw = hasRawDiff && rawVisibleIds.has(item.id);
                  const activeText = showingRaw ? item.rawText! : item.text;
                  const isLong = activeText.length > 180;
                  const isExpanded = expandedIds.has(item.id);
                  const isCopied = copiedId === item.id;

                  return (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-4 px-4 py-3 hover:bg-white/[0.02]"
                    >
                      <div className="flex flex-col gap-1 pt-0.5 shrink-0 w-24">
                        <span className="font-mono text-[11px] text-[#6E6E78] tabular-nums">
                          {formatTime(item.timestamp)}
                        </span>
                        {item.appliedMode && item.appliedMode !== "Global" && (
                          <span className="w-fit rounded-[4px] border border-[#2A2A30] bg-[#111113] px-1.5 py-0.2 text-[10px] text-[#A1A1AA] truncate max-w-full">
                            {item.appliedMode}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-[13px] text-[#F4F4F6] leading-relaxed select-text break-words whitespace-pre-wrap ${
                            !isExpanded && isLong ? "line-clamp-2" : ""
                          }`}
                        >
                          {activeText}
                        </p>
                        <div className="mt-1 flex items-center gap-3">
                          {isLong && (
                            <button
                              type="button"
                              onClick={() => toggleSetItem(setExpandedIds, item.id)}
                              className="text-[11px] font-medium text-[#A1A1AA] hover:text-[#F4F4F6] cursor-pointer"
                            >
                              {isExpanded ? "Show less" : "Show full text"}
                            </button>
                          )}
                          {hasRawDiff && (
                            <button
                              type="button"
                              onClick={() => toggleSetItem(setRawVisibleIds, item.id)}
                              className="text-[11px] font-medium text-[#FF5722] hover:underline cursor-pointer"
                            >
                              {showingRaw ? "Show cleaned" : "Show raw"}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pt-0.5">
                        <span className="hidden sm:inline font-mono text-[11px] text-[#6E6E78] tabular-nums w-9 text-right">
                          {item.wordCount}w
                        </span>

                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          className={`inline-flex items-center gap-1 rounded-[6px] border px-2.5 py-1 text-xs cursor-pointer ${
                            isCopied
                              ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]"
                              : "border-[#2A2A30] bg-[#111113] text-[#A1A1AA] hover:border-[#3B3B44] hover:text-[#F4F4F6]"
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3 w-3" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => removeHistoryItem(item.id)}
                          className="rounded-[6px] p-1.5 text-[#6E6E78] hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                          title="Delete entry"
                          aria-label="Delete transcript entry"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
