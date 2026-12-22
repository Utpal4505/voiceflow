import {
  AppContextPayload,
  AppModeRule,
  DEFAULT_APP_MODE_RULES,
  DEFAULT_OUTPUT_CLEANUP_CONFIG,
  OutputCleanupConfig,
  OutputStyle,
} from './settings.js';

export interface OutputPipelineResult {
  text: string;
  rawText: string;
  appliedMode: string;
  style: OutputStyle;
}

const TECH_TERM_ENTRIES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:vs\s+code|vscode)\b/gi, 'VS Code'],
  [/\bgithub\b/gi, 'GitHub'],
  [/\bgitlab\b/gi, 'GitLab'],
  [/\btypescript\b/gi, 'TypeScript'],
  [/\bjavascript\b/gi, 'JavaScript'],
  [/\bnext\.?\s*js\b/gi, 'Next.js'],
  [/\bnode\.?\s*js\b/gi, 'Node.js'],
  [/\btailwind\s*css\b/gi, 'Tailwind CSS'],
  [/\bpostgres(?:ql)?\b/gi, 'PostgreSQL'],
  [/\bsqlite\b/gi, 'SQLite'],
  [/\bopenai\b/gi, 'OpenAI'],
  [/\bchatgpt\b/gi, 'ChatGPT'],
  [/\banthropic\b/gi, 'Anthropic'],
  [/\bvoice\s*flow\b/gi, 'VoiceFlow'],
  [/\btauri\b/gi, 'Tauri'],
  [/\b(?:kubectl|cube\s+cuttle)\b/gi, 'kubectl'],
  [/\boauth\b/gi, 'OAuth'],
  [/\bapis\b/gi, 'APIs'],
  [/\bapi\b/gi, 'API'],
  [/\bsdk\b/gi, 'SDK'],
  [/\bcli\b/gi, 'CLI'],
  [/\bjson\b/gi, 'JSON'],
  [/\byaml\b/gi, 'YAML'],
  [/\bhtml\b/gi, 'HTML'],
  [/\bcss\b/gi, 'CSS'],
  [/\bsql\b/gi, 'SQL'],
  [/\bpnpm\b/gi, 'pnpm'],
  [/\bnpm\b/gi, 'npm'],
  [/\bjwt\b/gi, 'JWT'],
  [/\burl\b/gi, 'URL'],
  [/\bhttps\b/gi, 'HTTPS'],
  [/\bhttp\b/gi, 'HTTP'],
  [/\bcpu\b/gi, 'CPU'],
  [/\bgpu\b/gi, 'GPU'],
  [/\bram\b/gi, 'RAM'],
  [/\bui\b/gi, 'UI'],
  [/\bux\b/gi, 'UX'],
];

const SPOKEN_FORMATTING_ENTRIES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\s*\b(?:new|next)\s+paragraph\b[.,]?\s*/gi, '\n\n'],
  [/\s*\b(?:new|next)\s+line\b[.,]?\s*/gi, '\n'],
  [/\s*\bbullet\s+point\b[.,]?\s*/gi, '\n- '],
];

const SPOKEN_SYMBOL_ENTRIES: ReadonlyArray<readonly [RegExp, string]> = [
  [/\s*\bquestion\s+mark\b[.,]?/gi, '?'],
  [/\s*\bexclamation\s+(?:mark|point)\b[.,]?/gi, '!'],
  [/\s*\b(?:full\s+stop|period)\b[.,]?/gi, '.'],
  [/\s*\bcomma\b[.,]?/gi, ','],
  [/\s*\bsemicolon\b[.,]?/gi, ';'],
  [/\s*\bcolon\b[.,]?/gi, ':'],
  [/\bopen\s+quote\b\s*/gi, '"'],
  [/\s*\bclose\s+quote\b/gi, '"'],
  [/\bhashtag\b\s*/gi, '#'],
  [/\bat\s+sign\b\s*/gi, '@'],
];

const FILLER_REGEX = /\b(?:um+|uh+|er+|ah+|hmm+)\b[,\s]*/gi;
const STUTTER_REGEX =
  /\b(i|we|you|the|a|an|to|in|on|is|it|and|but|so|or)\s+\1\b/gi;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveMode(
  config: OutputCleanupConfig,
  appContext?: Partial<AppContextPayload> | null,
  modeRules: AppModeRule[] = DEFAULT_APP_MODE_RULES,
): { appliedMode: string; style: OutputStyle; stripTrailingPeriod: boolean } {
  const category = appContext?.category;
  if (category && category !== 'default') {
    const matched = modeRules.find((r) => r.enabled && r.category === category);
    if (matched) {
      return {
        appliedMode: matched.label,
        style: matched.style,
        stripTrailingPeriod: matched.stripTrailingPeriod,
      };
    }
  }

  return {
    appliedMode: config.style === 'verbatim' ? 'Verbatim' : 'Global',
    style: config.style,
    stripTrailingPeriod: false,
  };
}

function normalizeSpacing(input: string, capitalizeSentences: boolean): string {
  let out = input
    .split('\n')
    .map((line) =>
      line
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/([,;!?])([^\s\d"')\]])/g, '$1 $2')
        .trim(),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (capitalizeSentences && out.length > 0) {
    out = out.replace(/(^|[.!?]\s+|\n)([a-z])/g, (_, prefix: string, ch: string) => {
      return `${prefix}${ch.toUpperCase()}`;
    });
  }

  return out;
}

export function runOutputPipeline(
  rawText: string,
  partialConfig?: Partial<OutputCleanupConfig> | null,
  appContext?: Partial<AppContextPayload> | null,
  modeRules?: AppModeRule[] | null,
): OutputPipelineResult {
  const config: OutputCleanupConfig = {
    ...DEFAULT_OUTPUT_CLEANUP_CONFIG,
    ...partialConfig,
    replacements: partialConfig?.replacements ?? DEFAULT_OUTPUT_CLEANUP_CONFIG.replacements,
  };

  const rules = modeRules && modeRules.length > 0 ? modeRules : DEFAULT_APP_MODE_RULES;
  const resolved = resolveMode(config, appContext, rules);

  const normalizedRaw = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalizedRaw) {
    return {
      text: '',
      rawText: normalizedRaw,
      appliedMode: resolved.appliedMode,
      style: resolved.style,
    };
  }

  if (resolved.style === 'verbatim') {
    return {
      text: normalizedRaw,
      rawText: normalizedRaw,
      appliedMode: resolved.appliedMode,
      style: resolved.style,
    };
  }

  let text = normalizedRaw;

  if (config.spokenFormatting) {
    for (const [pattern, replacement] of SPOKEN_FORMATTING_ENTRIES) {
      text = text.replace(pattern, replacement);
    }
  }

  if (config.spokenSymbols) {
    for (const [pattern, replacement] of SPOKEN_SYMBOL_ENTRIES) {
      text = text.replace(pattern, replacement);
    }
  }

  if (config.removeFillers) {
    text = text.replace(FILLER_REGEX, ' ').replace(STUTTER_REGEX, '$1');
  }

  if (config.techTerms) {
    for (const [pattern, replacement] of TECH_TERM_ENTRIES) {
      text = text.replace(pattern, replacement);
    }
  }

  for (const rule of config.replacements) {
    if (!rule.enabled) continue;
    const from = rule.from.trim();
    if (!from) continue;

    const escaped = escapeRegExp(from);
    const hasWordEdges = /^\w/.test(from) && /\w$/.test(from);
    const regex = new RegExp(hasWordEdges ? `\\b${escaped}\\b` : escaped, 'gi');
    text = text.replace(regex, rule.to);
  }

  const shouldCapitalize = resolved.style === 'polished' || resolved.style === 'casual';
  text = normalizeSpacing(text, shouldCapitalize);

  if (
    resolved.stripTrailingPeriod &&
    text.endsWith('.') &&
    !text.endsWith('...') &&
    !text.includes('\n') &&
    !/[.!?]\s+/.test(text.slice(0, -1))
  ) {
    text = text.slice(0, -1);
  }

  return {
    text,
    rawText: normalizedRaw,
    appliedMode: resolved.appliedMode,
    style: resolved.style,
  };
}
