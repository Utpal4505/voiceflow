import { useMemo, useState } from "react";
import { Check, Copy, Download, FileText, Search, Trash2, X } from "lucide-react";
import { HistoryItem, useHistoryStore } from "../../stores/historyStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { getShortcutDisplay } from "../../utils/platform";

type ModeFilter = "all" | "en" | "translate";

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
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [confirmingClear, setConfirmingClear] = useState(false);
  const shortcutInfo = getShortcutDisplay(globalShortcut);

  const totalWords = useMemo(
    () => history.reduce((sum, item) => sum + (item.wordCount || 0), 0),
    [history]
  );

  const filteredHistory = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return history.filter((item) => {
      if (modeFilter === "en" && item.mode !== "en") return false;
      if (modeFilter === "translate" && item.mode !== "translate") return false;
      if (query && !item.text.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [history, searchTerm, modeFilter]);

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
    try {
      await navigator.clipboard.writeText(item.text);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleExportTxt() {
    if (filteredHistory.length === 0) return;
    const lines = filteredHistory.map((item) => {
      const dateStr = new Date(item.timestamp).toLocaleString();
      const modeStr = item.mode === "translate" ? "[TR→EN]" : item.mode === "en" ? "[EN]" : "";
      return `[${dateStr}] ${modeStr}\n${item.text}\n`;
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
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-8 select-none">
      {/* Top Page Header & Action Bar */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white">History</h1>
            <p className="mt-0.5 text-xs text-slate-400">
              {history.length === 0
                ? "Your recent dictations stay stored locally on this device."
                : `${history.length} ${history.length === 1 ? "entry" : "entries"} saved locally (${totalWords.toLocaleString()} words total)${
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#181818] hover:bg-white/[0.06] disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-slate-200 transition cursor-pointer"
                title="Export visible entries to a text file"
              >
                <Download className="h-3.5 w-3.5 text-slate-400" />
                <span>Export .txt</span>
              </button>

              {confirmingClear ? (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/35 bg-red-500/10 px-2 py-1">
                  <span className="px-1 text-xs font-medium text-red-200">Clear all?</span>
                  <button
                    type="button"
                    onClick={() => {
                      clearHistory();
                      setConfirmingClear(false);
                    }}
                    className="rounded-md bg-red-500 hover:bg-red-600 px-2.5 py-1 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    Delete all
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingClear(false)}
                    className="rounded-md px-2 py-1 text-xs text-slate-300 hover:text-white transition cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingClear(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/[0.08] hover:bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-300 transition cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear history</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Search + Filter Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search past dictations..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-xl border border-white/[0.08] bg-[#141414] pl-9 pr-8 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none transition focus:border-[#FF5722]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:text-slate-200 cursor-pointer"
                title="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div
            className="inline-flex items-center rounded-xl border border-white/[0.08] bg-[#141414] p-1 self-start sm:self-auto"
            role="group"
            aria-label="Filter history by speech mode"
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "en", label: "English (EN)" },
                { id: "translate", label: "Translated (TR→EN)" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModeFilter(tab.id)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                  modeFilter === tab.id
                    ? "bg-[#282828] text-white font-semibold border border-white/[0.12]"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Day-Grouped Compact Timeline */}
      {filteredHistory.length === 0 ? (
        <div className="rounded-xl border border-white/[0.07] bg-[#181818] p-12 text-center flex flex-col items-center justify-center gap-2">
          <FileText className="h-7 w-7 text-slate-600" />
          <span className="text-sm font-medium text-slate-200">
            {searchTerm || modeFilter !== "all" ? "No matching transcripts" : "No dictations recorded yet"}
          </span>
          <p className="text-xs text-slate-400 max-w-sm flex items-center justify-center gap-1.5 mt-1">
            {searchTerm || modeFilter !== "all" ? (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setModeFilter("all");
                }}
                className="text-[#FF5722] hover:text-[#FF7A50] font-medium cursor-pointer"
              >
                Reset filters
              </button>
            ) : (
              <>
                <span>Press</span>
                {shortcutInfo.parts.map((part, idx) => (
                  <span key={`${part}-${idx}`} className="inline-flex items-center gap-1">
                    {idx > 0 && <span className="text-slate-500 font-bold">+</span>}
                    <kbd className="vf-keycap">{part}</kbd>
                  </span>
                ))}
                <span>anywhere to start voice typing.</span>
              </>
            )}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {groupedDays.map((group) => (
            <section key={group.key} className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold text-slate-400">{group.label}</h2>
                <span className="font-mono text-[11px] text-slate-500">
                  {group.items.length} {group.items.length === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#181818] divide-y divide-white/[0.05] overflow-hidden">
                {group.items.map((item) => {
                  const isLong = item.text.length > 180;
                  const isExpanded = expandedIds.has(item.id);
                  const isCopied = copiedId === item.id;

                  return (
                    <div
                      key={item.id}
                      className="group flex items-start justify-between gap-4 px-4 py-3 hover:bg-white/[0.025] transition-colors"
                    >
                      {/* Timestamp + Optional Mode Badge */}
                      <div className="flex items-center gap-2 pt-0.5 shrink-0 w-32">
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatTime(item.timestamp)}
                        </span>
                        {item.mode && (
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                              item.mode === "translate"
                                ? "bg-[#FF5722]/15 text-[#FF7A50]"
                                : "bg-white/[0.06] text-slate-300"
                            }`}
                          >
                            {item.mode === "translate" ? "TR→EN" : "EN"}
                          </span>
                        )}
                      </div>

                      {/* Transcript Body */}
                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-[13px] text-slate-100 leading-relaxed select-text break-words ${
                            !isExpanded && isLong ? "line-clamp-2" : ""
                          }`}
                        >
                          {item.text}
                        </p>
                        {isLong && (
                          <button
                            type="button"
                            onClick={() => toggleExpanded(item.id)}
                            className="mt-1 text-[11px] font-medium text-slate-400 hover:text-white cursor-pointer"
                          >
                            {isExpanded ? "Show less" : "Show full text"}
                          </button>
                        )}
                      </div>

                      {/* Word Count + Actions */}
                      <div className="flex items-center gap-2 shrink-0 pt-0.5">
                        <span className="hidden sm:inline font-mono text-[11px] text-slate-500 tabular-nums w-9 text-right">
                          {item.wordCount}w
                        </span>

                        <button
                          type="button"
                          onClick={() => handleCopy(item)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs transition cursor-pointer ${
                            isCopied
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                              : "border-white/[0.08] bg-[#141414] text-slate-300 hover:border-white/20 hover:text-white"
                          }`}
                          title="Copy to clipboard"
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
                          className="rounded-lg p-1.5 text-slate-500 opacity-60 group-hover:opacity-100 hover:bg-red-500/10 hover:text-red-400 transition cursor-pointer"
                          title="Delete entry"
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
