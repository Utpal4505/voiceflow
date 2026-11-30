import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { existsSync, createWriteStream, promises as fs } from 'node:fs';
import * as http from 'node:http';
import * as https from 'node:https';
import * as os from 'node:os';
import * as path from 'node:path';
import { MODEL_CATALOG, ModelInfo, WhisperModelId } from '@voiceflow/contracts';

const MOONSHINE_BASE_URL = 'https://download.moonshine.ai/model/small-streaming-en/quantized';

const MOONSHINE_ASSET_FILES: ReadonlyArray<{ name: string; bytes: number }> = [
  { name: 'decoder_kv.ort', bytes: 81_435_904 },
  { name: 'encoder.ort', bytes: 43_853_224 },
  { name: 'frontend.ort', bytes: 30_984_200 },
  { name: 'cross_kv.ort', bytes: 5_298_736 },
  { name: 'adapter.ort', bytes: 2_867_424 },
  { name: 'tokenizer.bin', bytes: 249_974 },
  { name: 'streaming_config.json', bytes: 512 },
];

const LEGACY_WHISPER_FALLBACK_ORDER: ReadonlyArray<WhisperModelId> = [
  'small.en',
  'small',
  'base.en',
  'base.en-q5_0',
  'base',
  'tiny.en',
  'tiny',
  'medium.en',
  'medium',
  'large-v3',
];

@Injectable()
export class ModelsService implements OnModuleInit {
  private readonly logger = new Logger(ModelsService.name);
  private activeModelId: WhisperModelId = 'moonshine-small-streaming';
  private readonly downloadingModels = new Map<string, number>();

  onModuleInit(): void {
    this.ensureActiveModelInstalled();
  }

  private getMoonshineDir(modelsDir = this.getModelsDir()): string {
    return path.join(modelsDir, 'moonshine', 'small-streaming');
  }

  private hasMoonshineInstalled(modelsDir = this.getModelsDir()): boolean {
    const moonshineDir = this.getMoonshineDir(modelsDir);
    return (
      existsSync(path.join(moonshineDir, 'encoder.ort')) &&
      existsSync(path.join(moonshineDir, 'decoder_kv.ort')) &&
      (existsSync(path.join(moonshineDir, 'frontend.ort')) ||
        existsSync(path.join(moonshineDir, 'frontend.model.ort')))
    );
  }

  private ensureActiveModelInstalled(): void {
    const installed = this.getModels().filter((m) => m.installed);
    if (installed.length > 0 && !installed.some((m) => m.id === this.activeModelId)) {
      this.activeModelId = installed[0].id;
      this.logger.log(`Initialized active model to installed model on disk: ${this.activeModelId}`);
    }
  }

  getModelsDir(): string {
    const base =
      process.env.APPDATA ||
      (process.platform === 'darwin'
        ? path.join(os.homedir(), 'Library', 'Application Support')
        : path.join(os.homedir(), '.config'));
    const dir = path.join(base, 'VoiceFlow', 'models');
    if (!existsSync(dir)) {
      fs.mkdir(dir, { recursive: true }).catch(() => {});
    }
    return dir;
  }

  getActiveModelId(): WhisperModelId {
    this.ensureActiveModelInstalled();
    return this.activeModelId;
  }

  getEnglishWhisperModelId(): WhisperModelId {
    const dir = this.getModelsDir();
    if (existsSync(path.join(dir, 'ggml-small.en-q5_1.bin'))) {
      return 'small.en-q5_1';
    }
    for (const candidate of LEGACY_WHISPER_FALLBACK_ORDER) {
      if (existsSync(path.join(dir, `ggml-${candidate}.bin`))) {
        return candidate;
      }
    }
    return 'small.en-q5_1';
  }

  setActiveModel(modelId: WhisperModelId): void {
    this.activeModelId = modelId;
    this.logger.log(`Active model changed to: ${modelId}`);
  }

  getModels(): ModelInfo[] {
    const dir = this.getModelsDir();

    return MODEL_CATALOG.map((cat) => {
      const installed =
        cat.id === 'moonshine-small-streaming'
          ? this.hasMoonshineInstalled(dir)
          : existsSync(path.join(dir, `ggml-${cat.id}.bin`));
      const downloadProgress = this.downloadingModels.get(cat.id);

      return {
        ...cat,
        installed,
        active: cat.id === this.activeModelId,
        downloadProgress,
      };
    });
  }

  async deleteModel(modelId: WhisperModelId): Promise<void> {
    if (modelId === 'moonshine-small-streaming') {
      const moonshineDir = this.getMoonshineDir();
      if (existsSync(moonshineDir)) {
        await fs.rm(moonshineDir, { recursive: true, force: true });
        this.logger.log(`Deleted model directory: ${modelId}`);
      }
    } else {
      const filePath = path.join(this.getModelsDir(), `ggml-${modelId}.bin`);
      if (existsSync(filePath)) {
        await fs.unlink(filePath);
        this.logger.log(`Deleted model: ${modelId}`);
      }
    }

    if (this.activeModelId === modelId) {
      const remaining = this.getModels().find((m) => m.installed);
      this.activeModelId = remaining ? remaining.id : 'moonshine-small-streaming';
    }
  }

  async downloadModel(
    modelId: WhisperModelId,
    onProgress: (progress: number, downloadedBytes: number, totalBytes: number) => void,
  ): Promise<void> {
    if (this.downloadingModels.has(modelId)) {
      return;
    }

    if (modelId === 'moonshine-small-streaming') {
      await this.downloadMoonshineModel(onProgress);
      return;
    }

    const dir = this.getModelsDir();
    const finalPath = path.join(dir, `ggml-${modelId}.bin`);
    const partPath = `${finalPath}.part`;
    const url = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${modelId}.bin`;

    this.downloadingModels.set(modelId, 0);
    this.logger.log(`Starting download for ${modelId} from ${url}`);

    try {
      await this.downloadWithRedirect(url, partPath, (downloaded, total) => {
        const percent = total > 0 ? Math.round((downloaded / total) * 100) : 0;
        this.downloadingModels.set(modelId, percent);
        onProgress(percent, downloaded, total);
      });

      await fs.rename(partPath, finalPath);
      this.logger.log(`Successfully downloaded model: ${modelId}`);

      if (!this.getModels().some((m) => m.installed && m.id === this.activeModelId)) {
        this.activeModelId = modelId;
      }
    } catch (err) {
      await fs.unlink(partPath).catch(() => {});
      throw err;
    } finally {
      this.downloadingModels.delete(modelId);
    }
  }

  private async downloadMoonshineModel(
    onProgress: (progress: number, downloadedBytes: number, totalBytes: number) => void,
  ): Promise<void> {
    const modelId: WhisperModelId = 'moonshine-small-streaming';
    const moonshineDir = this.getMoonshineDir();
    await fs.mkdir(moonshineDir, { recursive: true });

    const totalExpectedBytes = MOONSHINE_ASSET_FILES.reduce((sum, f) => sum + f.bytes, 0);
    let completedBytes = 0;
    const partFiles: Array<{ partPath: string; finalPath: string }> = [];

    this.downloadingModels.set(modelId, 0);
    this.logger.log(`Starting multi-file download for ${modelId} from ${MOONSHINE_BASE_URL}`);

    try {
      for (const asset of MOONSHINE_ASSET_FILES) {
        const finalPath = path.join(moonshineDir, asset.name);
        const partPath = `${finalPath}.part`;
        partFiles.push({ partPath, finalPath });

        await this.downloadWithRedirect(`${MOONSHINE_BASE_URL}/${asset.name}`, partPath, (downloaded) => {
          const aggregateDownloaded = completedBytes + downloaded;
          const percent = Math.min(99, Math.round((aggregateDownloaded / totalExpectedBytes) * 100));
          this.downloadingModels.set(modelId, percent);
          onProgress(percent, aggregateDownloaded, totalExpectedBytes);
        });

        completedBytes += asset.bytes;
      }

      for (const { partPath, finalPath } of partFiles) {
        await fs.rename(partPath, finalPath);
      }

      this.downloadingModels.set(modelId, 100);
      onProgress(100, totalExpectedBytes, totalExpectedBytes);
      this.logger.log(`Successfully downloaded model: ${modelId}`);

      if (!this.getModels().some((m) => m.installed && m.id === this.activeModelId)) {
        this.activeModelId = modelId;
      }
    } catch (err) {
      for (const { partPath } of partFiles) {
        await fs.unlink(partPath).catch(() => {});
      }
      throw err;
    } finally {
      this.downloadingModels.delete(modelId);
    }
  }

  private downloadWithRedirect(
    url: string,
    destPath: string,
    onProgress: (downloaded: number, total: number) => void,
    redirectCount = 0,
  ): Promise<void> {
    if (redirectCount > 5) {
      return Promise.reject(new Error('Too many redirects while downloading model'));
    }

    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;

      client
        .get(url, (res) => {
          if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            return resolve(
              this.downloadWithRedirect(res.headers.location, destPath, onProgress, redirectCount + 1),
            );
          }

          if (res.statusCode !== 200) {
            return reject(new Error(`Failed to download model (HTTP ${res.statusCode})`));
          }

          const totalBytes = parseInt(res.headers['content-length'] || '0', 10);
          let downloadedBytes = 0;
          const fileStream = createWriteStream(destPath);

          res.on('data', (chunk: Buffer) => {
            downloadedBytes += chunk.length;
            onProgress(downloadedBytes, totalBytes);
          });

          res.pipe(fileStream);

          fileStream.on('finish', () => {
            fileStream.close();
            resolve();
          });

          fileStream.on('error', (err) => {
            fs.unlink(destPath).catch(() => {});
            reject(err);
          });
        })
        .on('error', reject);
    });
  }
}
