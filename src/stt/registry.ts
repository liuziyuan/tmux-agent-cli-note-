'use strict';

import * as path from 'path';
import * as os from 'os';
import * as fs from 'fs';
import { SttModelMeta, SttModelsConfig } from './types';
import { SttAdapter } from './adapters/base';
import { WhisperCppAdapter } from './adapters/whisper-cpp';
import { SenseVoiceAdapter } from './adapters/sensevoice';
import { FasterWhisperAdapter } from './adapters/faster-whisper';
import { VoskAdapter } from './adapters/vosk';
import { ParaformerAdapter } from './adapters/paraformer';
import { MacOSSpeechAdapter } from './adapters/macos-speech';

const MODELS_DIR = path.join(os.homedir(), '.note', 'models');
const CONFIG_PATH = path.join(os.homedir(), '.note-models.json');

const adapters: SttAdapter[] = [
  new WhisperCppAdapter(),
  new SenseVoiceAdapter(),
  new FasterWhisperAdapter(),
  new VoskAdapter(),
  new ParaformerAdapter(),
  new MacOSSpeechAdapter(),
];

export function getAdapters(): SttAdapter[] {
  return adapters;
}

export function getAdapter(backend: string): SttAdapter | undefined {
  return adapters.find(a => a.backend === backend);
}

export function detectBackend(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.bin' || ext === '.gguf') return 'whisper-cpp';
  if (ext === '.zip') return 'vosk';
  return 'whisper-cpp';
}

export function ensureModelsDir(): string {
  if (!fs.existsSync(MODELS_DIR)) {
    fs.mkdirSync(MODELS_DIR, { recursive: true });
  }
  return MODELS_DIR;
}

export function loadModelsConfig(): SttModelsConfig {
  try {
    const data = fs.readFileSync(CONFIG_PATH, 'utf8');
    return JSON.parse(data) as SttModelsConfig;
  } catch {
    return { defaultModel: null, models: [] };
  }
}

export function saveModelsConfig(config: SttModelsConfig): void {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8');
}

export function getDefaultModel(): SttModelMeta | null {
  const config = loadModelsConfig();
  if (!config.defaultModel) return null;
  return config.models.find(m => m.id === config.defaultModel) || null;
}

export function getInstalledModels(): SttModelMeta[] {
  return loadModelsConfig().models;
}

export function registerModel(model: SttModelMeta): void {
  const config = loadModelsConfig();
  const existing = config.models.findIndex(m => m.id === model.id);
  if (existing >= 0) {
    config.models[existing] = model;
  } else {
    config.models.push(model);
  }
  if (!config.defaultModel) {
    config.defaultModel = model.id;
  }
  saveModelsConfig(config);
}

export function removeModel(id: string): boolean {
  const config = loadModelsConfig();
  const idx = config.models.findIndex(m => m.id === id);
  if (idx < 0) return false;
  const model = config.models[idx];
  // Delete model file
  try {
    if (fs.existsSync(model.filePath)) {
      fs.unlinkSync(model.filePath);
    }
  } catch { /* ignore */ }
  config.models.splice(idx, 1);
  if (config.defaultModel === id) {
    config.defaultModel = config.models.length > 0 ? config.models[0].id : null;
  }
  saveModelsConfig(config);
  return true;
}

export function setDefaultModel(id: string): boolean {
  const config = loadModelsConfig();
  if (!config.models.find(m => m.id === id)) return false;
  config.defaultModel = id;
  saveModelsConfig(config);
  return true;
}
