import { z } from 'zod';
import { WhisperModelIdSchema } from './models.js';

export const SettingsSchema = z.object({
  globalShortcut: z.string().default('CmdOrCtrl+Space'),
  activeModelId: WhisperModelIdSchema.default('moonshine-small-streaming'),
  microphoneDeviceId: z.string().default('default'),
  telemetryEnabled: z.boolean().default(true),
});

export type Settings = z.infer<typeof SettingsSchema>;
