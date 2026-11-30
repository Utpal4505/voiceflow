export function isMac(): boolean {
  if (typeof window === "undefined") return false;
  return /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function getDefaultShortcutString(): string {
  return isMac() ? "Alt+Space" : "Control+Space";
}

export function formatShortcutParts(shortcut?: string): string[] {
  const raw = (shortcut || getDefaultShortcutString()).trim();
  const mac = isMac();

  return raw
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((part) => {
      switch (part.toLowerCase()) {
        case "control":
        case "ctrl":
          return mac ? "⌃ Ctrl" : "Ctrl";
        case "alt":
        case "option":
          return mac ? "⌥ Option" : "Alt";
        case "shift":
          return mac ? "⇧ Shift" : "Shift";
        case "super":
        case "cmd":
        case "command":
        case "meta":
        case "win":
          return mac ? "⌘ Cmd" : "Win";
        case "backquote":
          return "`";
        case "minus":
          return "-";
        case "equal":
          return "=";
        case "bracketleft":
          return "[";
        case "bracketright":
          return "]";
        case "backslash":
          return "\\";
        case "semicolon":
          return ";";
        case "quote":
          return "'";
        case "comma":
          return ",";
        case "period":
          return ".";
        case "slash":
          return "/";
        default:
          if (part.startsWith("Key") && part.length === 4) return part.slice(3);
          if (part.startsWith("Digit") && part.length === 6) return part.slice(5);
          return part;
      }
    });
}

const SUPPORTED_PRIMARY_CODES = new Set<string>([
  "Space",
  "Tab",
  "Backquote",
  "Minus",
  "Equal",
  "BracketLeft",
  "BracketRight",
  "Backslash",
  "Semicolon",
  "Quote",
  "Comma",
  "Period",
  "Slash",
  "Insert",
  "Pause",
  "CapsLock",
]);

export function keyboardEventToShortcutString(
  e: KeyboardEvent
): { ok: true; shortcut: string } | { ok: false; error: string } | null {
  // Ignore bare modifier presses until primary key arrives
  if (
    e.key === "Control" ||
    e.key === "Shift" ||
    e.key === "Alt" ||
    e.key === "Meta"
  ) {
    return null;
  }

  let primaryToken: string | null = null;
  let isFunctionKey = false;

  if (SUPPORTED_PRIMARY_CODES.has(e.code)) {
    primaryToken = e.code;
    isFunctionKey = e.code === "Pause";
  } else if (/^Key[A-Z]$/.test(e.code) || /^Digit[0-9]$/.test(e.code)) {
    primaryToken = e.code;
  } else if (/^F([1-9]|1[0-2])$/.test(e.code)) {
    primaryToken = e.code;
    isFunctionKey = true;
  }

  if (!primaryToken) {
    return { ok: false, error: `Unsupported key '${e.key}'. Try Space, A–Z, 0–9, or F1–F12.` };
  }

  if (!e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey && !isFunctionKey) {
    return {
      ok: false,
      error: "Include Ctrl, Alt, or Shift (or use F1–F12) so normal typing isn't intercepted.",
    };
  }

  if (isMac() && e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && primaryToken === "Space") {
    return {
      ok: false,
      error: "Command+Space is reserved by macOS Spotlight. Use Option+Space or Control+Space.",
    };
  }

  const parts: string[] = [];
  if (e.ctrlKey) parts.push("Control");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  if (e.metaKey) parts.push("Super");
  parts.push(primaryToken);

  return { ok: true, shortcut: parts.join("+") };
}

export function getShortcutDisplay(shortcut?: string): {
  parts: string[];
  modKey: string;
  key: string;
  description: string;
  altModKey?: string;
} {
  const parts = formatShortcutParts(shortcut);
  const key = parts[parts.length - 1] || "Space";
  const modKey = parts.length > 1 ? parts.slice(0, -1).join(" + ") : key;

  if (isMac()) {
    return {
      parts,
      modKey,
      key,
      description:
        "Press this hotkey anywhere on macOS—in VS Code, Cursor, Slack, or Notes—to dictate directly into your active cursor without switching windows.",
      altModKey: "⌃ Ctrl",
    };
  }
  return {
    parts,
    modKey,
    key,
    description:
      "Press this hotkey anywhere in Windows—in VS Code, Slack, Word, or Chrome—to dictate directly into your active cursor without switching windows.",
  };
}
