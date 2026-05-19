'use strict';

import { spawnSync, execSync } from 'child_process';
import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { SttAdapter } from './base';
import { SttModelMeta, TranscriptionResult } from '../types';

const SWIFT_SCRIPT = `
import Speech
import Foundation

let audioPath = CommandLine.arguments[1]
let localeId = CommandLine.arguments[2]
let url = URL(fileURLWithPath: audioPath)
let locale = Locale(identifier: localeId)

guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.isAvailable else {
    fputs("SFSpeechRecognizer unavailable for locale \\(localeId)\\n", stderr)
    exit(1)
}

let request = SFSpeechURLRecognitionRequest(url: url)
request.requiresOnDeviceRecognition = true

let semaphore = DispatchSemaphore(value: 0)
var output = ""

recognizer.recognitionTask(with: request) { result, error in
    if let result = result, result.isFinal {
        output = result.bestTranscription.formattedString
        semaphore.signal()
    } else if error != nil {
        semaphore.signal()
    }
}

semaphore.wait()
print(output)
`.trim();

function resolveLocale(lang: string | undefined): string {
  switch (lang) {
    case 'zh-cn': return 'zh-CN';
    case 'zh-tw': return 'zh-TW';
    case 'en': return 'en-US';
    case 'ja': return 'ja-JP';
    case 'ko': return 'ko-KR';
    default: return 'en-US';
  }
}

function getSwiftScriptPath(): string {
  const p = path.join(os.homedir(), '.note', 'macos-speech.swift');
  if (!fs.existsSync(p)) {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, SWIFT_SCRIPT);
  }
  return p;
}

export class MacOSSpeechAdapter implements SttAdapter {
  readonly backend = 'macos-speech';
  readonly requiredTools = ['swift'];

  isAvailable(): boolean {
    if (process.platform !== 'darwin') return false;
    try {
      execSync('which swift', { encoding: 'utf8', stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  }

  transcribe(audioPath: string, model: SttModelMeta): TranscriptionResult {
    const locale = resolveLocale(model.language);
    const scriptPath = getSwiftScriptPath();

    const result = spawnSync(
      'swift',
      [scriptPath, audioPath, locale],
      { encoding: 'utf8', timeout: 60_000 }
    );

    if (result.error || result.status !== 0) {
      const msg = result.error?.message || result.stderr || 'unknown error';
      return { text: '', error: `macos-speech failed: ${msg}` };
    }
    return { text: result.stdout.trim() };
  }

  modelFileExtension(): string {
    return '';
  }
}
