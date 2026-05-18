'use strict';

export interface SttModelMeta {
  id: string;
  name: string;
  backend: string;
  sourceUrl: string;
  filePath: string;
  installedAt: string;
  sizeBytes: number;
  language?: string;
}

export interface SttModelsConfig {
  defaultModel: string | null;
  models: SttModelMeta[];
}

export interface TranscriptionResult {
  text: string;
  error?: string;
}
