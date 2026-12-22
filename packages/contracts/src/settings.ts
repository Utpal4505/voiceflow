import { z } from 'zod';
import { WhisperModelIdSchema } from './models.js';

export const OutputStyleSchema = z.enum(['polished', 'casual', 'code', 'verbatim']);
export type OutputStyle = z.infer<typeof OutputStyleSchema>;

export const OutputReplacementSchema = z.object({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  enabled: z.boolean().default(true),
});
export type OutputReplacement = z.infer<typeof OutputReplacementSchema>;

export const OutputCleanupConfigSchema = z.object({
  removeFillers: z.boolean().default(true),
  spokenFormatting: z.boolean().default(true),
  spokenSymbols: z.boolean().default(false),
  techTerms: z.boolean().default(true),
  style: OutputStyleSchema.default('polished'),
  replacements: z.array(OutputReplacementSchema).default([]),
});
export type OutputCleanupConfig = z.infer<typeof OutputCleanupConfigSchema>;

export const AppContextCategorySchema = z.enum(['developer', 'browser', 'notes', 'chat', 'default']);
export type AppContextCategory = z.infer<typeof AppContextCategorySchema>;

export const AppContextPayloadSchema = z.object({
  appName: z.string(),
  windowTitle: z.string().default(''),
  category: AppContextCategorySchema.default('default'),
});
export type AppContextPayload = z.infer<typeof AppContextPayloadSchema>;

export const AppModeRuleSchema = z.object({
  id: z.string(),
  label: z.string(),
  category: AppContextCategorySchema,
  enabled: z.boolean().default(true),
  style: OutputStyleSchema.default('polished'),
  stripTrailingPeriod: z.boolean().default(false),
});
export type AppModeRule = z.infer<typeof AppModeRuleSchema>;

export const DEFAULT_OUTPUT_CLEANUP_CONFIG: OutputCleanupConfig = {
  removeFillers: true,
  spokenFormatting: true,
  spokenSymbols: false,
  techTerms: true,
  style: 'polished',
  replacements: [],
};

export const DEFAULT_APP_MODE_RULES: AppModeRule[] = [
  {
    id: 'mode-developer',
    label: 'Code & Terminal',
    category: 'developer',
    enabled: true,
    style: 'code',
    stripTrailingPeriod: true,
  },
  {
    id: 'mode-chat',
    label: 'Chat & Messaging',
    category: 'chat',
    enabled: true,
    style: 'casual',
    stripTrailingPeriod: true,
  },
  {
    id: 'mode-notes',
    label: 'Notes & Docs',
    category: 'notes',
    enabled: true,
    style: 'polished',
    stripTrailingPeriod: false,
  },
  {
    id: 'mode-browser',
    label: 'Web Browser',
    category: 'browser',
    enabled: false,
    style: 'polished',
    stripTrailingPeriod: false,
  },
];

export const SettingsSchema = z.object({
  globalShortcut: z.string().default('CmdOrCtrl+Space'),
  activeModelId: WhisperModelIdSchema.default('moonshine-small-streaming'),
  microphoneDeviceId: z.string().default('default'),
  telemetryEnabled: z.boolean().default(true),
});

export type Settings = z.infer<typeof SettingsSchema>;
