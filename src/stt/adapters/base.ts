'use strict';

import { SttModelMeta, TranscriptionResult } from '../types';

export interface SttAdapter {
  readonly backend: string;
  readonly requiredTools: string[];
  isAvailable(): boolean;
  transcribe(audioPath: string, model: SttModelMeta): TranscriptionResult;
  modelFileExtension(): string;
  postInstall?(downloadedPath: string): string;
  predownload?(modelId: string): void;
}
