import { invoke } from "@tauri-apps/api/core";
import { Eye, Mic } from "lucide-react";
import { useState } from "react";
import type { OverlayPosition } from "../../stores/settingsStore";

interface Props {
  value: OverlayPosition;
  onChange: (pos: OverlayPosition) => void;
}

const POSITION_OPTIONS: Array<{
  id: OverlayPosition;
  label: string;
  hint: string;
}> = [
  { id: "top-center", label: "Top Center", hint: "Clean header area" },
  { id: "center", label: "Center", hint: "Middle of active screen" },
  { id: "bottom-center", label: "Bottom Center", hint: "Above taskbar (Default)" },
];

export default function HudPositionPreview({ value, onChange }: Props) {
  const [previewing, setPreviewing] = useState(false);

  async function handleTestOnScreen(pos: OverlayPosition) {
    setPreviewing(true);
    try {
      await invoke("preview_overlay_position", { position: pos });
    } catch {
      // Non-Tauri browser preview
    } finally {
      setTimeout(() => setPreviewing(false), 2200);
    }
  }

  const pillPlacementClass =
    value === "top-center"
      ? "top-3"
      : value === "center"
      ? "top-1/2 -translate-y-1/2"
      : "bottom-6";

  return (
    <div className="flex flex-col gap-3.5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-medium text-[#F4F4F6]">Overlay HUD position</div>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            Choose where the floating dictation capsule appears when you press your shortcut.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleTestOnScreen(value)}
          className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2A2A30] bg-[#111113] hover:border-[#3B3B44] px-3 py-1.5 text-xs font-medium text-[#F4F4F6] cursor-pointer shrink-0"
        >
          <Eye className="h-3.5 w-3.5 text-[#FF5722]" />
          <span>{previewing ? "Showing on screen…" : "Preview on screen"}</span>
        </button>
      </div>

      {/* Interactive Live Desktop Monitor Prototype */}
      <div className="relative h-40 w-full rounded-[8px] border border-[#2A2A30] bg-[#111113] overflow-hidden select-none">
        {/* Mock Active Desktop App Window */}
        <div className="mx-auto mt-4 w-[76%] h-[72%] rounded-[6px] border border-[#2A2A30] bg-[#17171A] p-2.5 flex flex-col gap-1.5 opacity-80">
          <div className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#3B3B44]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#3B3B44]" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#3B3B44]" />
            <span className="ml-2 h-1.5 w-16 rounded-full bg-[#2A2A30]" />
          </div>
          <div className="mt-1 space-y-1.5">
            <div className="h-1.5 w-3/4 rounded-full bg-[#2A2A30]" />
            <div className="h-1.5 w-1/2 rounded-full bg-[#2A2A30]" />
            <div className="h-1.5 w-2/3 rounded-full bg-[#24242A]" />
          </div>
        </div>

        {/* Mock Taskbar */}
        <div className="absolute bottom-0 inset-x-0 h-4 border-t border-[#2A2A30] bg-[#0D0D0F] flex items-center justify-center gap-1.5 px-3">
          <span className="h-1.5 w-1.5 rounded-[2px] bg-[#3B3B44]" />
          <span className="h-1.5 w-4 rounded-[2px] bg-[#2A2A30]" />
          <span className="h-1.5 w-1.5 rounded-[2px] bg-[#3B3B44]" />
        </div>

        {/* Live Animated Capsule Prototype */}
        <div
          className={`absolute left-1/2 -translate-x-1/2 transition-all duration-150 ease-out ${pillPlacementClass}`}
        >
          <div className="flex items-center gap-2 rounded-full border border-[#FF5722]/70 bg-[#141417] px-2.5 py-1 shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#FF5722]">
              <Mic className="h-2.5 w-2.5 text-white" />
            </span>
            <div className="flex items-center gap-[2px] h-2.5">
              {[0.5, 0.9, 0.65, 1, 0.7].map((h, idx) => (
                <span
                  key={idx}
                  className="w-[2px] rounded-full bg-[#FF5722]"
                  style={{ height: `${Math.round(h * 100)}%` }}
                />
              ))}
            </div>
            <span className="text-[10px] font-medium text-[#F4F4F6] whitespace-nowrap">
              Listening…
            </span>
            <span className="rounded-[4px] border border-[#2A2A30] bg-[#1E1E22] px-1 text-[9px] font-mono text-[#A1A1AA]">
              ↵
            </span>
          </div>
        </div>
      </div>

      {/* Position Options */}
      <div className="grid grid-cols-3 gap-2">
        {POSITION_OPTIONS.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`vf-instant rounded-[6px] border p-2.5 text-left cursor-pointer ${
                active
                  ? "border-[#FF5722] bg-[#FF5722]/12 text-[#F4F4F6]"
                  : "border-[#2A2A30] bg-[#111113] text-[#A1A1AA] hover:border-[#3B3B44]"
              }`}
            >
              <div className="text-xs font-semibold text-[#F4F4F6]">{opt.label}</div>
              <div className="mt-0.5 text-[11px] text-[#6E6E78]">{opt.hint}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
