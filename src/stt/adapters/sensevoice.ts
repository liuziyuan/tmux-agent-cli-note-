'use strict';

import { spawnSync, execSync } from 'child_process';
import { SttAdapter } from './base';
import { SttModelMeta, TranscriptionResult } from '../types';
import { getSttLanguage } from '../../config';

const INFER_SCRIPT = [
  'import sys',
  // Redirect stdout to stderr during model loading so progress/download messages
  // don't pollute the transcription output that the caller reads from stdout.
  '_out = sys.stdout; sys.stdout = sys.stderr',
  'from funasr import AutoModel',
  'm = AutoModel(model=sys.argv[1], trust_remote_code=True, disable_update=True)',
  'sys.stdout = _out',
  'from funasr.utils.postprocess_utils import rich_transcription_postprocess',
  "r = m.generate(input=sys.argv[2], language=sys.argv[3], use_itn=True)",
  "print(rich_transcription_postprocess(r[0]['text']) if r else '')",
].join('\n');

function resolveLang(lang: string): string {
  if (lang === 'zh-cn' || lang === 'zh-tw') return 'zh';
  return lang;
}

export class SenseVoiceAdapter implements SttAdapter {
  readonly backend = 'sensevoice';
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
    const globalLang = getSttLanguage();
    const rawLang = (model.language && model.language !== 'multi') ? model.language : globalLang;
    const effectiveLang = resolveLang(rawLang !== 'auto' ? rawLang : 'auto');

    const result = spawnSync(
      'python3',
      ['-c', INFER_SCRIPT, model.filePath, audioPath, effectiveLang],
      { encoding: 'utf8', timeout: 120_000 }
    );

    if (result.error || result.status !== 0) {
      const msg = result.error?.message || result.stderr || 'unknown error';
      return { text: '', error: `sensevoice failed: ${msg}` };
    }
    const text = result.stdout.trim().replace(/<\|[^|]*\|>/g, '').trim();
    return { text };
  }

  predownload(modelId: string): void {
    const script = 'from funasr import AutoModel; import sys; AutoModel(model=sys.argv[1], trust_remote_code=True, disable_update=True)';
    const result = spawnSync('python3', ['-c', script, modelId], { encoding: 'utf8', timeout: 600_000, stdio: 'inherit' });
    if (result.error || result.status !== 0) {
      throw new Error(result.error?.message || 'sensevoice predownload failed');
    }
  }

  modelFileExtension(): string {
    return '';
  }
}
