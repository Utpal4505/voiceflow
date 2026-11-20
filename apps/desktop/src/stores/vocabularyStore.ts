import { create } from "zustand";

export interface VocabularyItem {
  id: string;
  term: string;
  replacement?: string;
  category: "tech" | "acronym" | "name" | "general";
  createdAt: number;
}

interface VocabularyStore {
  terms: VocabularyItem[];
  addTerm: (term: string, replacement?: string, category?: VocabularyItem["category"]) => void;
  removeTerm: (id: string) => void;
  clearTerms: () => void;
  getVocabularyPrompt: () => string;
  applyReplacements: (rawText: string) => string;
}

const STORAGE_KEY = "voiceflow_vocabulary_terms";

const DEFAULT_TERMS: VocabularyItem[] = [
  { id: "1", term: "VoiceFlow", category: "name", createdAt: Date.now() },
  { id: "2", term: "Whisper", category: "tech", createdAt: Date.now() },
  { id: "3", term: "Tauri", category: "tech", createdAt: Date.now() },
  { id: "4", term: "Kubernetes", replacement: "K8s", category: "tech", createdAt: Date.now() },
  { id: "5", term: "TypeScript", replacement: "TS", category: "tech", createdAt: Date.now() },
  { id: "6", term: "PostgreSQL", replacement: "Postgres", category: "tech", createdAt: Date.now() },
];

function loadFromStorage(): VocabularyItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_TERMS;
    return JSON.parse(raw);
  } catch {
    return DEFAULT_TERMS;
  }
}

function saveToStorage(items: VocabularyItem[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const useVocabularyStore = create<VocabularyStore>((set, get) => ({
  terms: loadFromStorage(),

  addTerm: (term, replacement, category = "general") => {
    const trimmed = term.trim();
    if (!trimmed) return;

    const newItem: VocabularyItem = {
      id: crypto.randomUUID(),
      term: trimmed,
      replacement: replacement?.trim() || undefined,
      category,
      createdAt: Date.now(),
    };

    set((state) => {
      const updated = [newItem, ...state.terms];
      saveToStorage(updated);
      return { terms: updated };
    });
  },

  removeTerm: (id) => {
    set((state) => {
      const updated = state.terms.filter((t) => t.id !== id);
      saveToStorage(updated);
      return { terms: updated };
    });
  },

  clearTerms: () => {
    saveToStorage([]);
    set({ terms: [] });
  },

  /**
   * Generates a comma-delimited prompt biasing string for Whisper's `--prompt` flag.
   */
  getVocabularyPrompt: () => {
    const terms = get().terms;
    if (!terms || terms.length === 0) return "";
    const unique = Array.from(new Set(terms.map((t) => t.term.trim()).filter(Boolean)));
    return unique.slice(0, 35).join(", ");
  },

  /**
   * Post-processes transcribed text by applying user dictionary replacements
   * and common voice formatting macros ("new line", "new paragraph", "tab").
   */
  applyReplacements: (rawText: string) => {
    if (!rawText) return "";
    let processed = rawText;

    // 1. Spoken formatting commands (Voice macros)
    processed = processed
      .replace(/\b(?:new paragraph|next paragraph)\b/gi, "\n\n")
      .replace(/\b(?:new line|newline|next line)\b/gi, "\n")
      .replace(/\b(?:indent|tab key)\b/gi, "\t");

    // 2. User vocabulary replacements & snippet expansion
    const terms = get().terms;
    for (const item of terms) {
      if (item.replacement && item.replacement.trim().length > 0) {
        const pattern = new RegExp(`\\b${escapeRegExp(item.term)}\\b`, "gi");
        processed = processed.replace(pattern, item.replacement);
      }
    }

    // 3. Clean up spaces adjacent to newlines
    processed = processed
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n[ \t]+/g, "\n");

    return processed;
  },
}));
