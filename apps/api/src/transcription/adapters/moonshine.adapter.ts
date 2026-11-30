import { spawn, ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Logger } from '@nestjs/common';
import { ITranscriptionAdapter, TranscriptionResult, TranscriptionOptions } from './transcription.adapter.js';

interface MoonshineEvent {
  type: 'ready' | 'pong' | 'partial' | 'final' | 'error';
  text?: string;
  message?: string;
  model_arch?: number;
}

export class MoonshineSidecarAdapter implements ITranscriptionAdapter {
  readonly name = 'moonshine-sidecar';
  private readonly logger = new Logger(MoonshineSidecarAdapter.name);

  private child: ChildProcessWithoutNullStreams | null = null;
  private isReady = false;
  private stdoutBuffer = '';
  private activeFinalResolve: ((text: string) => void) | null = null;
  private activeFinalReject: ((err: Error) => void) | null = null;
  private onPartialCallback: ((text: string) => void) | null = null;
  private activeSessionId: string | null = null;

  private getAppDataPath(...subpaths: string[]): string {
    const base =
      process.env.APPDATA ||
      (process.platform === 'darwin'
        ? path.join(os.homedir(), 'Library', 'Application Support')
        : path.join(os.homedir(), '.config'));
    return path.join(base, 'VoiceFlow', ...subpaths);
  }

  private findBinaryPath(): string | null {
    const scriptDir = process.argv[1] ? path.dirname(process.argv[1]) : '';
    const nodeDir = path.dirname(process.execPath);
    const isWindows = process.platform === 'win32';
    const binName = isWindows ? 'moonshine-sidecar.exe' : 'moonshine-sidecar';

    const candidatePaths = [
      path.resolve(process.cwd(), 'bin', binName),
      path.resolve(process.cwd(), '..', 'bin', binName),
      path.resolve(process.cwd(), '..', '..', 'bin', binName),
      path.resolve(process.cwd(), 'resources', 'bin', binName),
      path.resolve(nodeDir, binName),
      path.resolve(scriptDir, 'bin', binName),
      this.getAppDataPath('bin', binName),
      'D:\\WORK\\voiceflow-experiments\\sidecar\\moonshine-sidecar.exe',
    ];

    for (const p of candidatePaths) {
      if (existsSync(p)) return p;
    }
    return null;
  }

  private findModelPath(): string | null {
    const candidatePaths = [
      this.getAppDataPath('models', 'moonshine', 'small-streaming'),
      path.resolve(process.cwd(), 'models', 'moonshine', 'small-streaming'),
      path.resolve(process.cwd(), '..', 'models', 'moonshine', 'small-streaming'),
      path.resolve(process.cwd(), '..', '..', 'models', 'moonshine', 'small-streaming'),
      'D:\\WORK\\voiceflow-experiments\\models\\small-streaming',
    ];

    for (const p of candidatePaths) {
      const hasEncoder = existsSync(path.join(p, 'encoder.ort'));
      const hasDecoder = existsSync(path.join(p, 'decoder_kv.ort'));
      const hasFrontend =
        existsSync(path.join(p, 'frontend.ort')) || existsSync(path.join(p, 'frontend.model.ort'));
      if (hasEncoder && hasDecoder && hasFrontend) return p;
    }
    return null;
  }

  async isAvailable(): Promise<boolean> {
    const binary = this.findBinaryPath();
    const model = this.findModelPath();
    return binary !== null && model !== null;
  }

  private ensureProcessStarted(): void {
    if (this.child && !this.child.killed && this.child.exitCode === null) {
      return;
    }

    const binaryPath = this.findBinaryPath();
    const modelPath = this.findModelPath();

    if (!binaryPath || !modelPath) {
      throw new Error(`Moonshine binary or model path not found (bin: ${binaryPath}, model: ${modelPath})`);
    }

    this.logger.log(`Spawning Moonshine sidecar: ${binaryPath} with model: ${modelPath}`);

    this.child = spawn(binaryPath, ['--model-path', modelPath, '--model-arch', '4'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    this.isReady = false;
    this.stdoutBuffer = '';

    this.child.stdout.on('data', (data: Buffer) => {
      this.stdoutBuffer += data.toString('utf-8');
      const lines = this.stdoutBuffer.split('\n');
      this.stdoutBuffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const event: MoonshineEvent = JSON.parse(trimmed);
          this.handleSidecarEvent(event);
        } catch (e) {
          this.logger.warn(`Failed to parse sidecar stdout: "${trimmed}"`);
        }
      }
    });

    this.child.stderr.on('data', (data: Buffer) => {
      this.logger.debug(`[Sidecar] ${data.toString('utf-8').trim()}`);
    });

    this.child.on('error', (err) => {
      this.logger.error(`Moonshine sidecar process error: ${err.message}`);
      if (this.activeFinalReject) {
        this.activeFinalReject(err);
        this.activeFinalReject = null;
        this.activeFinalResolve = null;
      }
    });

    this.child.on('exit', (code, signal) => {
      this.logger.warn(`Moonshine sidecar exited (code: ${code}, signal: ${signal})`);
      this.child = null;
      this.isReady = false;
      if (this.activeFinalReject) {
        this.activeFinalReject(new Error(`Moonshine sidecar exited unexpectedly with code ${code}`));
        this.activeFinalReject = null;
        this.activeFinalResolve = null;
      }
    });
  }

  private handleSidecarEvent(event: MoonshineEvent): void {
    switch (event.type) {
      case 'ready':
        this.isReady = true;
        this.logger.log('Moonshine sidecar is ready.');
        break;
      case 'partial':
        if (event.text && this.onPartialCallback) {
          this.onPartialCallback(event.text);
        }
        break;
      case 'final':
        if (this.activeFinalResolve) {
          this.activeFinalResolve(event.text || '');
          this.activeFinalResolve = null;
          this.activeFinalReject = null;
        }
        break;
      case 'error':
        this.logger.error(`Moonshine sidecar error event: ${event.message}`);
        if (this.activeFinalReject) {
          this.activeFinalReject(new Error(event.message || 'Unknown sidecar error'));
          this.activeFinalResolve = null;
          this.activeFinalReject = null;
        }
        break;
    }
  }

  // Live Streaming API
  startStreamingSession(sessionId: string, onPartial: (text: string) => void): void {
    this.ensureProcessStarted();
    this.activeSessionId = sessionId;
    this.onPartialCallback = onPartial;

    // Send Reset 'R' to ensure clean state
    this.sendControlFrame('R');
  }

  feedStreamingChunk(sessionId: string, pcmBuffer: Buffer): void {
    if (this.activeSessionId !== sessionId || !this.child?.stdin.writable) {
      return;
    }
    this.sendAudioFrame(pcmBuffer);
  }

  async stopStreamingSession(sessionId: string): Promise<string> {
    if (this.activeSessionId !== sessionId || !this.child?.stdin.writable) {
      return '';
    }

    return new Promise<string>((resolve, reject) => {
      this.activeFinalResolve = resolve;
      this.activeFinalReject = reject;
      this.onPartialCallback = null;

      // Send Stop 'S' frame
      this.sendControlFrame('S');

      // 5-second watchdog
      setTimeout(() => {
        if (this.activeFinalResolve === resolve) {
          this.activeFinalResolve = null;
          this.activeFinalReject = null;
          reject(new Error('Moonshine sidecar finalization timed out'));
        }
      }, 5000);
    });
  }

  cancelStreamingSession(sessionId: string): void {
    if (this.activeSessionId === sessionId) {
      this.activeSessionId = null;
      this.onPartialCallback = null;
      this.activeFinalResolve = null;
      this.activeFinalReject = null;
      if (this.child?.stdin.writable) {
        this.sendControlFrame('R');
      }
    }
  }

  // Binary Protocol Framing
  private sendControlFrame(opcode: 'S' | 'R' | 'P' | 'Q'): void {
    if (!this.child?.stdin.writable) return;
    const header = Buffer.alloc(5);
    header.write(opcode, 0, 1, 'ascii');
    header.writeUInt32LE(0, 1);
    this.child.stdin.write(header);
  }

  private sendAudioFrame(pcmBuffer: Buffer): void {
    if (!this.child?.stdin.writable) return;
    const header = Buffer.alloc(5);
    header.write('A', 0, 1, 'ascii');
    header.writeUInt32LE(pcmBuffer.length, 1);
    this.child.stdin.write(Buffer.concat([header, pcmBuffer]));
  }

  // ITranscriptionAdapter Batch Implementation
  async transcribe(
    audioPcm: Buffer,
    sampleRate: number,
    modelId: string,
    signal?: AbortSignal,
    _options?: TranscriptionOptions,
  ): Promise<TranscriptionResult> {
    if (!audioPcm || audioPcm.byteLength < 3200) {
      return {
        text: '',
        durationMs: 0,
        metrics: {
          audioDurationMs: 0,
          inferenceDurationMs: 0,
          rtf: 0,
          modelId,
        },
      };
    }

    this.ensureProcessStarted();

    const start = Date.now();
    const sessionId = `batch_${Date.now()}`;
    this.activeSessionId = sessionId;

    return new Promise<TranscriptionResult>((resolve, reject) => {
      const onAbort = () => {
        this.cancelStreamingSession(sessionId);
        reject(new Error('Transcription aborted'));
      };

      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }

      this.activeFinalResolve = (text: string) => {
        if (signal) signal.removeEventListener('abort', onAbort);
        const inferenceDurationMs = Date.now() - start;
        const byteRate = (sampleRate * 16) / 8;
        const audioDurationMs = byteRate > 0 ? Math.round((audioPcm.byteLength / byteRate) * 1000) : 0;
        const rtf = audioDurationMs > 0 ? Number((inferenceDurationMs / audioDurationMs).toFixed(3)) : 0;

        resolve({
          text,
          durationMs: inferenceDurationMs,
          metrics: {
            audioDurationMs,
            inferenceDurationMs,
            rtf,
            engineTier: 'cpu-avx2',
            modelId,
          },
        });
      };

      this.activeFinalReject = (err: Error) => {
        if (signal) signal.removeEventListener('abort', onAbort);
        reject(err);
      };

      // Feed complete audio then immediately send Stop
      this.sendAudioFrame(audioPcm);
      this.sendControlFrame('S');
    });
  }
}
