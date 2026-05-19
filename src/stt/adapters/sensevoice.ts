'use strict';

import { spawnSync, execSync } from 'child_process';
import { SttAdapter } from './base';
import { SttModelMeta, TranscriptionResult } from '../types';
import { getSttLanguage } from '../../config';

const INFER_SCRIPT = [
  'from funasr import AutoModel',
  'import sys',
  'm = AutoModel(model=sys.argv[1], trust_remote_code=True, disable_update=True)',
  "r = m.generate(input=sys.argv[2], language=sys.argv[3], use_itn=True)",
  "print(r[0]['text'] if r else '')",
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
    return { text: result.stdout.trim() };
  }

  modelFileExtension(): string {
    return '';
  }
}
