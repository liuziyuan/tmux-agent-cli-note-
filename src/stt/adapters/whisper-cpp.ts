'use strict';

import { execSync } from 'child_process';
import { SttAdapter } from './base';
import { SttModelMeta, TranscriptionResult } from '../types';
import { getSttLanguage } from '../../config';

function resolveLanguage(lang: string | undefined): { whisperLang?: string; prompt?: string } {
  if (!lang) return {};
  if (lang === 'zh-cn') return { whisperLang: 'zh', prompt: '以下是普通话的句子。' };
  if (lang === 'zh-tw') return { whisperLang: 'zh', prompt: '以下是繁體中文的句子。' };
  return { whisperLang: lang };
}

export class WhisperCppAdapter implements SttAdapter {
  readonly backend = 'whisper-cpp';
  readonly requiredTools = ['whisper-cli'];

  isAvailable(): boolean {
    try {
      execSync('which whisper-cli 2>/dev/null || which whisper-cpp 2>/dev/null || which whisper 2>/dev/null', { encoding: 'utf8' });
      return true;
    } catch {
      return false;
    }
  }

  transcribe(audioPath: string, model: SttModelMeta): TranscriptionResult {
    let cmd = 'whisper-cli';
    try {
      try {
        execSync('which whisper-cli', { encoding: 'utf8', stdio: 'pipe' });
      } catch {
        try {
          execSync('which whisper-cpp', { encoding: 'utf8', stdio: 'pipe' });
          cmd = 'whisper-cpp';
        } catch {
          cmd = 'whisper';
        }
      }

      const globalLang = getSttLanguage();
      const effectiveLang = (model.language && model.language !== 'multi')
        ? model.language
        : (globalLang !== 'auto' ? globalLang : undefined);
      const { whisperLang, prompt } = resolveLanguage(effectiveLang);
      const langFlag = whisperLang ? ` --language ${whisperLang}` : '';
      const promptFlag = prompt ? ` --prompt "${prompt}"` : '';
      const output = execSync(
        `${cmd} -m "${model.filePath}" -f "${audioPath}" -np${langFlag}${promptFlag}`,
        { encoding: 'utf8', timeout: 120_000, stdio: 'pipe' }
      );
      // Strip whisper-cli timestamp prefixes: [00:00:00.000 --> 00:00:05.000]
      const text = output
        .split('\n')
        .map(l => l.replace(/^\s*\[\d{2}:\d{2}:\d{2}\.\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}\.\d{3}\]\s*/, ''))
        .join('\n')
        .trim();
      return { text };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      return { text: '', error: `whisper-cpp failed: ${msg}` };
    }
  }

  modelFileExtension(): string {
    return '.bin';
  }
}
