import { describe, it, expect } from 'vitest';
import { DEFAULT_APP_MODE_RULES } from '@voiceflow/contracts';
import { OutputPipelineService } from './output-pipeline.service.js';

describe('OutputPipelineService', () => {
  const service = new OutputPipelineService();

  it('removes fillers and stutters while preserving normal words', () => {
    const result = service.process('um I I think uh we should check github tomorrow');
    expect(result.text).toBe('I think we should check GitHub tomorrow');
  });

  it('expands spoken formatting and symbols when enabled', () => {
    const result = service.process(
      'hello comma world new line bullet point check the api question mark',
      {
        spokenFormatting: true,
        spokenSymbols: true,
        techTerms: true,
      },
    );
    expect(result.text).toBe('Hello, world\n- check the API?');
  });

  it('applies custom misheard replacements case-insensitively', () => {
    const result = service.process('open cube cuttle and run boyce flow', {
      replacements: [
        { id: '1', from: 'boyce flow', to: 'VoiceFlow', enabled: true },
      ],
    });
    expect(result.text).toBe('Open kubectl and run VoiceFlow');
  });

  it('respects verbatim style without mutating fillers or casing', () => {
    const result = service.process('um hello github', { style: 'verbatim' });
    expect(result.text).toBe('um hello github');
    expect(result.appliedMode).toBe('Verbatim');
  });

  it('applies per-app developer mode from AppContext and strips trailing period on single-line commands', () => {
    const result = service.process(
      'run pnpm build in vs code.',
      { techTerms: true, style: 'polished' },
      { appName: 'VS Code', windowTitle: 'main.ts', category: 'developer' },
      DEFAULT_APP_MODE_RULES,
    );
    expect(result.appliedMode).toBe('Code & Terminal');
    expect(result.text).toBe('run pnpm build in VS Code');
  });

  it('applies chat mode and strips trailing period for single-sentence chat messages', () => {
    const result = service.process(
      'sounds good, see you at 5.',
      { style: 'polished' },
      { appName: 'Slack', windowTitle: '#general', category: 'chat' },
      DEFAULT_APP_MODE_RULES,
    );
    expect(result.appliedMode).toBe('Chat & Messaging');
    expect(result.text).toBe('Sounds good, see you at 5');
  });
});
