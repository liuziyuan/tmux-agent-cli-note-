'use strict';

import { spawnSync, execSync } from 'child_process';
import { SttAdapter } from './base';
import { SttModelMeta, TranscriptionResult } from '../types';

const INFER_SCRIPT = [
  'from funasr import AutoModel',
  'import sys',
  'm = AutoModel(model=sys.argv[1], trust_remote_code=True, disable_update=True)',
  'r = m.generate(input=sys.argv[2])',
  "print(r[0]['text'] if r else '')",
].join('\n');

export class ParaformerAdapter implements SttAdapter {
  readonly backend = 'paraformer';
  readonly requiredTools = ['python3', 'funasr'];

  isAvailable(): boolean {
    try {
      execSync('python3 -c "import funasr"', { encoding: 'utf8', stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  }

  transcribe(audioPath: string, model: SttModelMeta): TranscriptionResult {
    const result = spawnSync(
      'python3',
      ['-c', INFER_SCRIPT, model.filePath, audioPath],
      { encoding: 'utf8', timeout: 120_000 }
    );

    if (result.error || result.status !== 0) {
      const msg = result.error?.message || result.stderr || 'unknown error';
      return { text: '', error: `paraformer failed: ${msg}` };
    }
    return { text: result.stdout.trim() };
  }

  predownload(modelId: string): void {
    const script = 'from funasr import AutoModel; import sys; AutoModel(model=sys.argv[1], trust_remote_code=True, disable_update=True)';
    const result = spawnSync('python3', ['-c', script, modelId], { encoding: 'utf8', timeout: 600_000, stdio: 'inherit' });
    if (result.error || result.status !== 0) {
      throw new Error(result.error?.message || 'paraformer predownload failed');
    }
  }

  modelFileExtension(): string {
    return '';
  }
}
