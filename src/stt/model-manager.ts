'use strict';

import * as path from 'path';
import * as fs from 'fs';
import { execSync } from 'child_process';
import * as https from 'https';
import * as http from 'http';
import { SttModelMeta } from './types';
import { ensureModelsDir, registerModel, detectBackend, getAdapter } from './registry';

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

  const fileName = adapter.modelFileExtension() === path.extname(urlFileName)
    ? urlFileName
    : urlFileName.replace(/\.[^.]+$/, adapter.modelFileExtension());

  const destPath = path.join(modelsDir, fileName);
  console.log(`Downloading ${sourceUrl}...`);
  await downloadFile(sourceUrl, destPath);

  const stat = fs.statSync(destPath);
  const id = fileName;
  const model: SttModelMeta = {
    id,
    name: fileName.replace(/\.[^.]+$/, ''),
    backend,
    sourceUrl,
    filePath: destPath,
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
