'use strict';

import { installModel, listModels, checkTools } from './model-manager';
import { removeModel, setDefaultModel } from './registry';
import { getSttLanguage, setSttLanguage } from '../config';

export async function sttCli(args: string[]): Promise<void> {
  const subcommand = args[0];

  if (!subcommand || subcommand === 'help') {
    printHelp();
    return;
  }

  switch (subcommand) {
    case 'install': {
      const url = args[1];
      if (!url) {
        console.error('Usage: note stt install <url> [--backend <backend>] [--language <lang>]');
        process.exit(1);
      }
      let backend: string | undefined;
      const backendIdx = args.indexOf('--backend');
      if (backendIdx >= 0 && args[backendIdx + 1]) {
        backend = args[backendIdx + 1];
      }
      let language: string | undefined;
      const langIdx = args.indexOf('--language');
      if (langIdx >= 0 && args[langIdx + 1]) {
        language = args[langIdx + 1];
      }
      try {
        await installModel(url, backend, language);
      } catch (e: unknown) {
        console.error(`Install failed: ${e instanceof Error ? e.message : e}`);
        process.exit(1);
      }
      break;
    }

    case 'list': {
      const models = listModels();
      if (models.length === 0) {
        console.log('No STT models installed.');
        console.log('Install one: note stt install <huggingface-url>');
        return;
      }
      const config = require('./registry').loadModelsConfig();
      console.log('Installed STT models:\n');
      for (const m of models) {
        const isDefault = m.id === config.defaultModel ? '  [default]' : '';
        const sizeMB = m.sizeBytes > 0 ? `${(m.sizeBytes / 1024 / 1024).toFixed(1)}MB` : 'built-in';
        const lang = m.language || 'unknown';
        console.log(`  ${m.id}  ${sizeMB}  ${lang}${isDefault}`);
        console.log(`    backend: ${m.backend}`);
      }
      break;
    }

    case 'remove': {
      const id = args[1];
      if (!id) {
        console.error('Usage: note stt remove <id>');
        process.exit(1);
      }
      if (removeModel(id)) {
        console.log(`Removed: ${id}`);
      } else {
        console.error(`Model not found: ${id}`);
        process.exit(1);
      }
      break;
    }

    case 'default': {
      const id = args[1];
      if (!id) {
        console.error('Usage: note stt default <id>');
        process.exit(1);
      }
      if (setDefaultModel(id)) {
        console.log(`Default model set to: ${id}`);
      } else {
        console.error(`Model not found: ${id}`);
        process.exit(1);
      }
      break;
    }

    case 'language': {
      const lang = args[1];
      if (!lang) {
        console.log(`Current STT language: ${getSttLanguage()}`);
        console.log('Set with: note stt language <code>  (e.g. zh-cn, zh-tw, en, auto)');
      } else if (lang === 'zh') {
        console.error('Use zh-cn (Simplified) or zh-tw (Traditional) instead of zh.');
        process.exit(1);
      } else if (!/^(auto|[a-z]{2,3}(-[a-z]{2})?)$/.test(lang)) {
        console.error(`Invalid language code: "${lang}". Examples: zh-cn, zh-tw, en, ja, auto`);
        process.exit(1);
      } else {
        setSttLanguage(lang);
        console.log(`STT language set to: ${lang}`);
      }
      break;
    }

    case 'check': {
      checkTools();
      break;
    }

    default:
      console.error(`Unknown stt command: ${subcommand}`);
      printHelp();
      process.exit(1);
  }
}

function printHelp(): void {
  console.log(`Usage: note stt <command>

Commands:
  install <url> [--backend <b>] [--language <lang>]  Download and register STT model
  list                           List installed models
  remove <id>                    Delete a model
  default <id>                   Set default model
  language [<code>]              Get/set global transcription language (e.g. zh-cn, zh-tw, en, auto)
  check                          Check available tools`);
}
