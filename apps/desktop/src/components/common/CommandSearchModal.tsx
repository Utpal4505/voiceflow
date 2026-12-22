import { useEffect, useMemo, useRef, useState } from "react";
import {
  Cpu,
  History,
  Languages,
  Mic,
  Radio,
  Search,
  Sliders,
  Sparkles,
  X,
} from "lucide-react";

export type WorkspaceViewId =
  | "studio"
  | "history"
  | "output"
  | "speech"
  | "audio"
  | "wake-word"
  | "system"
  | "hardware";

interface SearchEntry {
  id: string;
  title: string;
  subtitle: string;
  group: "Workspace" | "Settings";
  view: WorkspaceViewId;
  keywords: string[];
  icon: typeof Mic;
}

const SEARCH_ENTRIES: SearchEntry[] = [
  {
    id: "nav-studio",
    title: "Voice Studio",
    subtitle: "Dictation pad, live mic meter, and active chain",
    group: "Workspace",
    view: "studio",
    keywords: ["dictate", "pad", "mic", "record", "home", "studio"],
    icon: Mic,
  },
  {
    id: "nav-history",
    title: "History",
    subtitle: "Search, copy, or export past dictations",
    group: "Workspace",
    view: "history",
    keywords: ["transcripts", "past", "export", "copy", "raw", "cleaned"],
    icon: History,
  },
  {
    id: "nav-output",
    title: "Output & App Modes",
    subtitle: "Auto-pause quiet apps, filler removal, word replacements, and per-app presets",
    group: "Workspace",
    view: "output",
    keywords: [
      "cleanup",
      "fillers",
      "um",
      "uh",
      "replacements",
      "misheard",
      "dictionary",
      "modes",
      "slack",
      "vscode",
      "terminal",
      "formatting",
      "codetantra",
      "quiet",
      "exclude",
      "pause",
      "exam",
      "proctor",
      "office",
      "excel",
      "powerpoint",
      "fullscreen",
    ],
    icon: Sparkles,
  },
  {
    id: "nav-speech",
    title: "Speech & Engine",
    subtitle: "Switch between Moonshine v2 and Whisper Small, pause delay, auto-paste",
    group: "Settings",
    view: "speech",
    keywords: ["moonshine", "whisper", "model", "download", "pause", "auto-paste", "actions"],
    icon: Languages,
  },
  {
    id: "nav-audio",
    title: "Audio & Microphone",
    subtitle: "Input device, speaker bleed protection, media mute/duck, and mic test",
    group: "Settings",
    view: "audio",
    keywords: [
      "input",
      "device",
      "bluetooth",
      "test",
      "permissions",
      "privacy",
      "speaker",
      "video",
      "mute",
      "duck",
      "echo",
      "isolation",
      "stereo mix",
    ],
    icon: Mic,
  },
  {
    id: "nav-wake-word",
    title: "Wake Word",
    subtitle: "Hands-free trigger phrase, sensitivity, and personal voice match",
    group: "Settings",
    view: "wake-word",
    keywords: ["hey voiceflow", "hey flow", "hands free", "calibrate", "sensitivity"],
    icon: Radio,
  },
  {
    id: "nav-system",
    title: "System, Shortcut & HUD Position",
    subtitle: "Overlay HUD placement (top, center, bottom), live preview, hotkey, and startup",
    group: "Settings",
    view: "system",
    keywords: [
      "hotkey",
      "shortcut",
      "ctrl+space",
      "autostart",
      "startup",
      "telemetry",
      "hud",
      "overlay",
      "position",
      "top center",
      "bottom center",
      "preview",
    ],
    icon: Sliders,
  },
  {
    id: "nav-hardware",
    title: "Hardware & Updates",
    subtitle: "CPU thread profile, acceleration tier, and app updates",
    group: "Settings",
    view: "hardware",
    keywords: ["cpu", "gpu", "cuda", "avx2", "metal", "version", "update"],
    icon: Cpu,
  },
];

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSelectView: (view: WorkspaceViewId) => void;
}

export default function CommandSearchModal({ isOpen, onClose, onSelectView }: Props) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SEARCH_ENTRIES;
    return SEARCH_ENTRIES.filter(
      (entry) =>
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.keywords.some((k) => k.includes(q))
    );
  }, [query]);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        onSelectView(filtered[selectedIndex].view);
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, filtered, selectedIndex, onSelectView, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 pt-20 px-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-[12px] border border-[#2A2A30] bg-[#17171A] shadow-[0_20px_60px_rgba(0,0,0,0.75)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Quick jump"
      >
        <div className="flex items-center gap-2.5 border-b border-[#2A2A30] bg-[#111113] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-[#6E6E78] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to studio, output rules, shortcuts, or settings..."
            className="flex-1 bg-transparent text-xs text-[#F4F4F6] placeholder-[#6E6E78] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-[6px] p-1 text-[#6E6E78] hover:text-[#F4F4F6] hover:bg-[#1E1E22] cursor-pointer"
            aria-label="Close quick jump"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6E6E78]">
              No matching settings or views for &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((entry, idx) => {
              const Icon = entry.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    onSelectView(entry.view);
                    onClose();
                  }}
                  className={`vf-instant flex w-full items-center justify-between gap-3 rounded-[8px] px-3 py-2 text-left cursor-pointer ${
                    isSelected ? "bg-[#1E1E22] text-[#F4F4F6]" : "text-[#A1A1AA]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border ${
                        isSelected
                          ? "border-[#FF5722]/40 bg-[#FF5722]/12 text-[#FF5722]"
                          : "border-[#2A2A30] bg-[#111113] text-[#6E6E78]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F4F4F6] truncate">{entry.title}</div>
                      <div className="text-[11px] text-[#6E6E78] truncate">{entry.subtitle}</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-[#6E6E78] shrink-0">{entry.group}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#2A2A30] bg-[#111113] px-3.5 py-2 text-[11px] text-[#6E6E78]">
          <span>Navigate with Up / Down arrows</span>
          <div className="flex items-center gap-2">
            <span>Select</span>
            <kbd className="vf-keycap">Enter</kbd>
            <span>Close</span>
            <kbd className="vf-keycap">Esc</kbd>
          </div>
        </div>
      </div>
    </div>
  );
}
