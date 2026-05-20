'use strict';

import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { execSync } from 'child_process';
import * as https from 'https';
import * as http from 'http';
import { SttModelMeta } from './types';
import { ensureModelsDir, registerModel, detectBackend, getAdapter, loadModelsConfig, saveModelsConfig } from './registry';

function getDirSize(dirPath: string): number {
  let total = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      total += getDirSize(full);
    } else {
      try { total += fs.statSync(full).size; } catch { /* ignore */ }
    }
  }
  return total;
}

function getModelCacheSize(modelId: string): number {
  // HuggingFace: ~/.cache/huggingface/hub/models--org--name
  const hfDir = path.join(os.homedir(), '.cache', 'huggingface', 'hub', 'models--' + modelId.replace(/\//g, '--'));
  // ModelScope: ~/.cache/modelscope/hub/models/org/name
  const msDir = path.join(os.homedir(), '.cache', 'modelscope', 'hub', 'models', modelId);
  const hfSize = fs.existsSync(hfDir) ? getDirSize(hfDir) : 0;
  const msSize = fs.existsSync(msDir) ? getDirSize(msDir) : 0;
  return hfSize + msSize;
}

function downloadFile(url: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    const file = fs.createWriteStream(dest);
    mod.get(url, { headers: { 'User-Agent': 'note-stt/1.0' } }, (response) => {
      // Follow redirects
      if (response.statusCode === 301 || response.statusCode === 302) {
        const redirectUrl = response.headers.location;
        if (redirectUrl) {
          file.close();
          fs.unlinkSync(dest);
          downloadFile(redirectUrl, dest).then(resolve).catch(reject);
          return;
        }
      }
      if (response.statusCode !== 200) {
        file.close();
        fs.unlinkSync(dest);
        reject(new Error(`HTTP ${response.statusCode}`));
        return;
      }
      response.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
    }).on('error', (e) => {
      file.close();
      try { fs.unlinkSync(dest); } catch { /* ignore */ }
      reject(e);
    });
  });
}

export async function installModel(sourceUrl: string, backendOverride?: string, language?: string): Promise<SttModelMeta> {
  const modelsDir = ensureModelsDir();
  const urlFileName = sourceUrl.split('/').pop() || 'model.bin';
  const backend = backendOverride || detectBackend(urlFileName);
  const adapter = getAdapter(backend);

  if (!adapter) {
    throw new Error(`Unknown backend: ${backend}`);
  }

  // Python-managed backends (e.g. sensevoice): model is a HF ID, not a downloaded file
  if (adapter.modelFileExtension() === '') {
    const id = sourceUrl.split('/').pop() || sourceUrl;
    const model: SttModelMeta = {
      id,
      name: id,
      backend,
      sourceUrl,
      filePath: sourceUrl,
      installedAt: new Date().toISOString(),
      sizeBytes: 0,
      language: language || 'multi',
    };
    registerModel(model);
    if (adapter.predownload) {
      console.log(`Downloading model ${sourceUrl} via ${backend}...`);
      adapter.predownload(sourceUrl);
      const sizeBytes = getModelCacheSize(sourceUrl);
      if (sizeBytes > 0) {
        const config = loadModelsConfig();
        const idx = config.models.findIndex(m => m.id === model.id);
        if (idx >= 0) config.models[idx].sizeBytes = sizeBytes;
        saveModelsConfig(config);
        model.sizeBytes = sizeBytes;
      }
      console.log(`Installed: ${model.name} (${(model.sizeBytes / 1024 / 1024).toFixed(1)}MB) [${backend}]`);
    } else {
      console.log(`Registered: ${model.name} [${backend}] (model downloaded by ${backend} on first use)`);
    }
    return model;
  }

  const fileName = adapter.modelFileExtension() === path.extname(urlFileName)
    ? urlFileName
    : urlFileName.replace(/\.[^.]+$/, adapter.modelFileExtension());

  const destPath = path.join(modelsDir, fileName);
  console.log(`Downloading ${sourceUrl}...`);
  await downloadFile(sourceUrl, destPath);

  const stat = fs.statSync(destPath);
  let finalPath = destPath;
  if (adapter.postInstall) {
    finalPath = adapter.postInstall(destPath);
  }
  const id = path.basename(finalPath);
  const model: SttModelMeta = {
    id,
    name: id.replace(/\.[^.]+$/, ''),
    backend,
    sourceUrl,
    filePath: finalPath,
    installedAt: new Date().toISOString(),
    sizeBytes: stat.size,
    language: language || 'multi',
  };

  registerModel(model);
  console.log(`Installed: ${model.name} (${(stat.size / 1024 / 1024).toFixed(1)}MB) [${backend}]`);
  return model;
}

export function listModels(): SttModelMeta[] {
  const { loadModelsConfig } = require('./registry');
  return loadModelsConfig().models;
}

export function checkTools(): void {
  const { getAdapters } = require('./registry');
  console.log('STT Tool Check:\n');

  // Check recording tools
  const recordTools = ['sox', 'arecord', 'ffmpeg'];
  console.log('Recording tools:');
  for (const tool of recordTools) {
    try {
      execSync(`which ${tool} 2>/dev/null`, { encoding: 'utf8' });
      console.log(`  ${tool}: ✓ found`);
    } catch {
      console.log(`  ${tool}: ✗ not found`);
    }
  }

  // Check inference backends
  console.log('\nInference backends:');
  for (const adapter of getAdapters()) {
    const available = adapter.isAvailable();
    console.log(`  ${adapter.backend}: ${available ? '✓' : '✗'} (${adapter.requiredTools.join(', ')})`);
  }
}
