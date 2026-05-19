'use strict';

import { spawnSync, execSync } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import { SttAdapter } from './base';
import { SttModelMeta, TranscriptionResult } from '../types';

const INFER_SCRIPT = [
  'import vosk, wave, json, sys',
  'vosk.SetLogLevel(-1)',
  'm = vosk.Model(sys.argv[1])',
  'wf = wave.open(sys.argv[2])',
  'r = vosk.KaldiRecognizer(m, wf.getframerate())',
  'r.SetWords(False)',
  'parts = []',
  'while True:',
  '    data = wf.readframes(4000)',
  '    if not data: break',
  '    if r.AcceptWaveform(data): parts.append(json.loads(r.Result())["text"])',
  'parts.append(json.loads(r.FinalResult())["text"])',
  'print("".join(parts).strip())',
].join('\n');

export class VoskAdapter implements SttAdapter {
  readonly backend = 'vosk';
  readonly requiredTools = ['python3', 'vosk'];

  isAvailable(): boolean {
    try {
      execSync('python3 -c "import vosk"', { encoding: 'utf8', stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  }

  postInstall(zipPath: string): string {
    const modelsDir = path.dirname(zipPath);
    execSync(`unzip -o "${zipPath}" -d "${modelsDir}"`, { stdio: 'pipe' });
    fs.unlinkSync(zipPath);
    // vosk zips extract to a vosk-model-* subdirectory
    const entries = fs.readdirSync(modelsDir)
      .filter(n => n.startsWith('vosk-model') && fs.statSync(path.join(modelsDir, n)).isDirectory());
    if (entries.length === 0) {
      throw new Error('Vosk zip did not extract a vosk-model-* directory');
    }
    return path.join(modelsDir, entries[entries.length - 1]);
  }

  transcribe(audioPath: string, model: SttModelMeta): TranscriptionResult {
    const result = spawnSync(
      'python3',
      ['-c', INFER_SCRIPT, model.filePath, audioPath],
      { encoding: 'utf8', timeout: 120_000 }
    );

    if (result.error || result.status !== 0) {
      const msg = result.error?.message || result.stderr || 'unknown error';
      return { text: '', error: `vosk failed: ${msg}` };
    }
    return { text: result.stdout.trim() };
  }

  modelFileExtension(): string {
    return '.zip';
  }
}
