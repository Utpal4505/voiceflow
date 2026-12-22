import { Injectable } from '@nestjs/common';
import {
  AppContextPayload,
  AppModeRule,
  OutputCleanupConfig,
  OutputPipelineResult,
  runOutputPipeline,
} from '@voiceflow/contracts';

@Injectable()
export class OutputPipelineService {
  process(
    rawText: string,
    outputConfig?: Partial<OutputCleanupConfig> | null,
    appContext?: Partial<AppContextPayload> | null,
    modeRules?: AppModeRule[] | null,
  ): OutputPipelineResult {
    return runOutputPipeline(rawText, outputConfig, appContext, modeRules);
  }
}
