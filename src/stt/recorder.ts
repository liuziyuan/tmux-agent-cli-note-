'use strict';

import { spawn, execSync } from 'child_process';
import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';

export type RecorderTool = 'sox' | 'arecord' | 'ffmpeg';

export function detectRecorder(): RecorderTool | null {
  const tools: RecorderTool[] = ['sox', 'arecord', 'ffmpeg'];
  for (const tool of tools) {
    try {
      execSync(`which ${tool} 2>/dev/null`, { encoding: 'utf8' });
      return tool;
    } catch { continue; }
  }
  return null;
}

export function getRecorderArgs(tool: RecorderTool, outputPath: string): string[] {
  switch (tool) {
    case 'sox':
      return ['-q', '-d', '-r', '16000', '-c', '1', '-t', 'wav', outputPath];
    case 'arecord':
      return ['-f', 'S16_LE', '-r', '16000', '-c', '1', outputPath];
    case 'ffmpeg':
      return ['-f', 'avfoundation', '-i', ':0', '-ar', '16000', '-ac', '1', '-y', outputPath];
  }
}

export function getRecorderLabel(tool: RecorderTool): string {
  switch (tool) {
    case 'sox': return 'sox';
    case 'arecord': return 'arecord (ALSA)';
    case 'ffmpeg': return 'ffmpeg';
  }
}

export interface RecordingSession {
  stop(onExit?: () => void): void;
  outputPath: string;
  tool: RecorderTool;
}

export function startRecording(outputDir?: string): RecordingSession {
  const tool = detectRecorder();
  if (!tool) {
    throw new Error('No recording tool found. Install sox, arecord, or ffmpeg.');
  }

  const dir = outputDir || path.join(os.homedir(), '.note', 'tmp');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const outputPath = path.join(dir, `stt-${Date.now()}.wav`);
  const args = getRecorderArgs(tool, outputPath);
  const proc = spawn(tool, args, { stdio: 'ignore' });

  let exited = false;
  proc.once('exit', () => { exited = true; });

  return {
    outputPath,
    tool,
    stop(onExit?: () => void) {
      if (onExit) {
        if (exited) {
          // process already exited before stop() was called
          setImmediate(onExit);
        } else {
          proc.once('exit', onExit);
        }
      }
      if (!exited) proc.kill('SIGTERM');
    },
  };
}
