import { z } from 'zod';

export const WhisperModelIdSchema = z.enum([
  'tiny.en',
  'tiny',
  'base.en-q5_0',
  'base.en',
  'base',
  'small.en-q5_1',
  'small.en',
  'small',
  'medium.en',
  'medium',
  'large-v3',
  'moonshine-small-streaming',
]);

export type WhisperModelId = z.infer<typeof WhisperModelIdSchema>;

export const HardwareProfileSchema = z.object({
  hasGpu: z.boolean(),
  gpuName: z.string().optional(),
  cpuModel: z.string(),
  logicalCores: z.number(),
  physicalCores: z.number(),
  optimalThreads: z.number(),
  engineTier: z.enum(['gpu-cuda', 'cpu-avx2', 'cpu-basic']),
  recommendedModelId: WhisperModelIdSchema,
  statusLabel: z.string(),
});

export type HardwareProfile = z.infer<typeof HardwareProfileSchema>;

export const ModelInfoSchema = z.object({
  id: WhisperModelIdSchema,
  name: z.string(),
  sizeMb: z.number(),
  languages: z.enum(['english-only', 'multilingual']),
  speed: z.enum(['Instant', 'Fast', 'Good', 'Moderate', 'Slow']),
  accuracy: z.number().min(1).max(5),
  installed: z.boolean(),
  active: z.boolean(),
  downloadProgress: z.number().optional(),
});

export type ModelInfo = z.infer<typeof ModelInfoSchema>;

export const MODEL_CATALOG: Omit<ModelInfo, 'installed' | 'active'>[] = [
  { id: 'moonshine-small-streaming', name: 'Moonshine v2 (Streaming)', sizeMb: 165, languages: 'english-only', speed: 'Instant', accuracy: 5 },
  { id: 'small.en-q5_1',             name: 'Whisper Small (English)',  sizeMb: 185, languages: 'english-only', speed: 'Fast',    accuracy: 4 },
];
