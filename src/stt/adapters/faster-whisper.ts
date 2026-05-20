'use strict';

import { spawnSync, execSync } from 'child_process';
import { SttAdapter } from './base';
import { SttModelMeta, TranscriptionResult } from '../types';
import { getSttLanguage } from '../../config';

const INFER_SCRIPT = [
  'from faster_whisper import WhisperModel',
  'import sys',
  'm = WhisperModel(sys.argv[1], compute_type="int8")',
  'lang = sys.argv[3] if sys.argv[3] else None',
  'prompt = sys.argv[4] if sys.argv[4] else None',
  'segs, _ = m.transcribe(sys.argv[2], language=lang, initial_prompt=prompt)',
  'print(" ".join(s.text for s in segs).strip())',
].join('\n');

function resolveLang(lang: string): { whisperLang: string; prompt: string } {
  if (lang === 'zh-cn') return { whisperLang: 'zh', prompt: '以下是普通话的句子。' };
  if (lang === 'zh-tw') return { whisperLang: 'zh', prompt: '以下是繁體中文的句子。' };
  if (lang === 'auto') return { whisperLang: '', prompt: '' };
  return { whisperLang: lang, prompt: '' };
}

export class FasterWhisperAdapter implements SttAdapter {
  readonly backend = 'faster-whisper';
  readonly requiredTools = ['python3', 'faster_whisper'];

  isAvailable(): boolean {
    try {
      execSync('python3 -c "import faster_whisper"', { encoding: 'utf8', stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  }

  transcribe(audioPath: string, model: SttModelMeta): TranscriptionResult {
    const globalLang = getSttLanguage();
    const rawLang = (model.language && model.language !== 'multi') ? model.language : globalLang;
    const { whisperLang, prompt } = resolveLang(rawLang);

    const result = spawnSync(
      'python3',
      ['-c', INFER_SCRIPT, model.filePath, audioPath, whisperLang, prompt],
      { encoding: 'utf8', timeout: 120_000 }
    );

    if (result.error || result.status !== 0) {
      const msg = result.error?.message || result.stderr || 'unknown error';
      return { text: '', error: `faster-whisper failed: ${msg}` };
    }
    return { text: result.stdout.trim() };
  }

  predownload(modelId: string): void {
    const script = 'from faster_whisper import WhisperModel; import sys; WhisperModel(sys.argv[1], compute_type="int8")';
    const result = spawnSync('python3', ['-c', script, modelId], { encoding: 'utf8', timeout: 600_000, stdio: 'inherit' });
    if (result.error || result.status !== 0) {
      throw new Error(result.error?.message || 'faster-whisper predownload failed');
    }
  }

  modelFileExtension(): string {
    return '';
  }
}
