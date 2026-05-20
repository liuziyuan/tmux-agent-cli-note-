'use strict';

import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { Screen, ANSI } from './screen';
import { Store } from './store';
import { Editor } from './editor';
import { ListView } from './list-view';
import Tmux from './tux';
import { AppState, AgentPane, AgentType, Config, MouseEvent } from './types';
import { loadConfig, setHooksBound } from './config';
import { getDefaultModel, getAdapter, getInstalledModels } from './stt/registry';
import { startRecording, RecordingSession, detectRecorder, getRecorderLabel } from './stt/recorder';
import { TranscriptionResult } from './stt/types';

export class App {
  private readonly dir: string;
  private readonly screen: Screen;
  private readonly store: Store;
  private state: AppState = AppState.LIST;
  private currentView: Editor | ListView | null = null;
  private running: boolean = false;
  private _keyBuf: string = '';
  private _escTimer: ReturnType<typeof setTimeout> | null = null;
  private _waitCallback: (() => void) | null = null;
  private _waitEnterOnly: boolean = false;
  private _selectAgents: AgentPane[] = [];
  private _selectEditor: Editor | null = null;
  private _selectContent: string = '';
  private _selectIdx: number = 0;
  private _config: Config;
  private _tmuxMouseOn: boolean;
  private _hooksBound: boolean;  // resolved: true=bound, false=declined or never asked
  private _pendingSend: { editor: Editor; paneId: string; label: string } | null = null;
  private _recording: RecordingSession | null = null;
  private _recordingStart: number = 0;
  private _recordingTimer: ReturnType<typeof setInterval> | null = null;
  private _recordingMode: string = 'NORMAL';
  private _sttPreviewText: string = '';
  private _sttPreviewEditor: Editor | null = null;
  private _sttPreviewMode: string = 'NORMAL';
  private _sttSelectEditor: Editor | null = null;
  private _sttSelectIdx: number = 0;

  constructor(dir: string) {
    this.dir = dir;
    this.screen = new Screen();
    this.store = new Store(dir);
    this._config = loadConfig();
    this._tmuxMouseOn = Tmux.isMouseEnabled();
    this._hooksBound = this._config.hooks.claude.bound === true;
    this._pendingSend = null;
  }

  run(): void {
    this.running = true;
    this.screen.init();

    // Cleanup on exit
    const cleanup = () => {
      this.running = false;
      this.screen.destroy();
      process.exit(0);
    };
    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);

    // Re-render on terminal resize
    process.stdout.on('resize', () => {
      if (this.currentView) {
        this.currentView.render();
      }
    });

    if (!this.store.hasNotes()) {
      // No notes — go directly to editor with a new note
      this._openNewEditor();
    } else {
      this._showList();
    }

    // Start reading keys
    process.stdin.on('data', (chunk) => {
      this._handleInput(chunk.toString());
    });
  }

  private _handleInput(data: string): void {
    // Buffer escape sequences
    this._keyBuf += data;

    // Process buffer: check for complete escape sequences
    const keys = this._parseKeys(this._keyBuf);
    if (keys !== null) {
      this._keyBuf = '';
      for (const key of keys) {
        if (typeof key === 'object') {
          this._dispatchMouse(key);
        } else {
          this._dispatchKey(key as string);
        }
      }
    }
  }

  private _parseKeys(buf: string): (string | MouseEvent)[] | null {
    if (buf.length === 0) return null;

    const keys: (string | MouseEvent)[] = [];
    let i = 0;
    let pending = false;

    while (i < buf.length) {
      if (buf[i] === '\x1b') {
        // Escape sequence
        if (i + 1 < buf.length) {
          if (buf[i + 1] === '[') {
            // X10 mouse: \x1b[M<btn><col><row> (3 bytes after M)
            if (i + 2 < buf.length && buf[i + 2] === 'M') {
              if (i + 5 < buf.length) {
                const mouse = this._parseX10Mouse(buf.charCodeAt(i + 3), buf.charCodeAt(i + 4), buf.charCodeAt(i + 5));
                if (mouse) keys.push(mouse);
                i += 6;
                continue;
              }
              // Incomplete X10 sequence
              pending = true;
              break;
            }
            // SGR mouse: \x1b[<btn;col;rowM or \x1b[<btn;col;rowm
            if (i + 2 < buf.length && buf[i + 2] === '<') {
              const end = this._findSgrEnd(buf, i + 3);
              if (end >= 0) {
                const seq = buf.slice(i, end + 1);
                const mouse = this._parseSgrMouse(seq);
                if (mouse) keys.push(mouse);
                i = end + 1;
                continue;
              }
              // Incomplete SGR sequence
              pending = true;
              break;
            }
            // General CSI sequence: \x1b[<params><final>
            // Collect parameter bytes (digits, semicolons, intermediate bytes)
            // until final byte (0x40-0x7E), then emit the full sequence as a key
            {
              let j = i + 2;
              let found = false;
              while (j < buf.length) {
                const c = buf.charCodeAt(j);
                if (c >= 0x40 && c <= 0x7e) {
                  // Final byte found — complete CSI sequence
                  keys.push(buf.slice(i, j + 1));
                  i = j + 1;
                  found = true;
                  break;
                }
                j++;
              }
              if (!found) {
                // Incomplete — wait for more data
                pending = true;
                break;
              }
              continue;
            }
          } else {
            // Alt+key or Esc followed by another key
            // Treat as bare Esc, next char will be processed separately
            keys.push('\x1b');
            i += 1;
            continue;
          }
        } else {
          // Just Esc, might be followed by more
          pending = true;
          break;
        }
      } else {
        // Regular character
        keys.push(buf[i]);
        i += 1;
      }
    }

    if (pending && keys.length === 0) {
      // Wait for more data to complete sequence
      // But also set a timeout for bare Esc
      if (buf === '\x1b') {
        // Use a short timer to detect bare Esc vs escape sequence start
        if (!this._escTimer) {
          this._escTimer = setTimeout(() => {
            this._escTimer = null;
            if (this._keyBuf === '\x1b') {
              this._keyBuf = '';
              this._dispatchKey('\x1b');
            }
          }, 50);
        }
        return null;
      }
      return null;
    }

    if (this._escTimer) {
      clearTimeout(this._escTimer);
      this._escTimer = null;
    }

    // Return remaining unprocessed part as part of keys if pending
    if (pending) {
      return null;
    }

    return keys;
  }

  /** Parse X10 mouse: button/col/row bytes (each offset by 32) */
  private _parseX10Mouse(bBtn: number, bCol: number, bRow: number): MouseEvent | null {
    const col = bCol - 32;
    const row = bRow - 32;
    const btn = bBtn - 32; // remove encoding offset
    if (btn & 64) {
      return { row, col, type: (btn & 1) ? 'wheel-down' : 'wheel-up' };
    }
    const btnType = btn & 3;
    if (btnType === 3) {
      return { row, col, type: 'release' };
    }
    if (btnType !== 0) return null;
    const isMotion = (btn & 32) !== 0;
    return { row, col, type: isMotion ? 'drag' : 'press' };
  }

  /** Find end of SGR mouse sequence starting after \x1b[< — returns index of M/m terminator */
  private _findSgrEnd(buf: string, start: number): number {
    for (let j = start; j < buf.length; j++) {
      const c = buf[j];
      if (c === 'M' || c === 'm') return j;
      // SGR params: digits and semicolons only
      if (!((c >= '0' && c <= '9') || c === ';')) return -1;
    }
    return -1; // incomplete
  }

  /** Parse SGR mouse: \x1b[<btn;col;rowM or \x1b[<btn;col;rowm */
  private _parseSgrMouse(seq: string): MouseEvent | null {
    const match = seq.match(/^\x1b\[<(\d+);(\d+);(\d+)(M|m)$/);
    if (!match) return null;
    const rawBtn = parseInt(match[1], 10);
    const col = parseInt(match[2], 10);
    const row = parseInt(match[3], 10);
    const isRelease = match[4] === 'm';
    if (rawBtn & 64) {
      if (isRelease) return null;
      return { row, col, type: (rawBtn & 1) ? 'wheel-down' : 'wheel-up' };
    }
    const btnType = rawBtn & 3;
    if (btnType !== 0) return null;
    const isMotion = (rawBtn & 32) !== 0;
    let type: 'press' | 'drag' | 'release';
    if (isRelease) {
      type = 'release';
    } else if (isMotion) {
      type = 'drag';
    } else {
      type = 'press';
    }
    return { row, col, type };
  }

  private _dispatchKey(key: string): void {
    if (this.state === AppState.CONFIRM) {
      this._handleConfirm(key);
      return;
    }
    if (this.state === AppState.WAIT_KEY) {
      if (this._waitEnterOnly) {
        if (key !== '\r') return;
        this._waitEnterOnly = false;
      } else {
        // Ignore pure escape/control keys
        if (key === '\x1b' || key.startsWith('\x1b[')) return;
      }
      this.state = AppState.EDITOR;
      if (this._waitCallback) {
        this._waitCallback();
        this._waitCallback = null;
      }
      return;
    }
    if (this.state === AppState.SELECT) {
      this._handleSelectKey(key);
      return;
    }
    if (this.state === AppState.RECORDING) {
      this._handleRecordingKey(key);
      return;
    }
    if (this.state === AppState.STT_PREVIEW) {
      this._handleSttPreviewKey(key);
      return;
    }
    if (this.state === AppState.STT_SELECT) {
      this._handleSttSelectKey(key);
      return;
    }
    if (this.state === AppState.LIST) {
      if (this.currentView instanceof ListView) {
        this.currentView.handleKey(key);
      }
      return;
    }
    if (this.state === AppState.EDITOR) {
      if (this.currentView instanceof Editor) {
        this.currentView.handleKey(key);
      }
      return;
    }
  }

  private _dispatchMouse(event: MouseEvent): void {
    if (this.state === AppState.EDITOR && this.currentView instanceof Editor) {
      this.currentView.handleMouseEvent(event);
    }
  }

  private _showList(): void {
    this.state = AppState.LIST;
    this._tryLinkSessions();
    const lv = new ListView(this.screen, this.store);
    lv.on('select', (id) => this._openEditor(id));
    lv.on('new', () => this._openNewEditor());
    lv.on('quit', () => this._quit());
    lv.on('empty', () => this._openNewEditor());
    this.currentView = lv;
    lv.render();
  }

  private _openNewEditor(): void {
    const note = this.store.createNote();
    this._openEditor(note.id);
  }

  private _openEditor(noteId: string): void {
    this.state = AppState.EDITOR;
    const editor = new Editor(this.screen, this.store, noteId, this._config.cursor.insertStyle, this._tmuxMouseOn);
    editor.on('quit', () => {
      if (this.store.hasNotes()) {
        this._showList();
      } else {
        this._quit();
      }
    });
    editor.on('send', () => this._handleSend(editor));
    editor.on('list', () => this._showList());
    editor.on('record', () => this._startRecording(editor));
    editor.on('stt-models', () => this._showSttModelSelector(editor));
    this.currentView = editor;
    editor.render();
  }

  private _handleSend(editor: Editor): void {
    const content = editor.content.trim();
    if (!content) {
      this.screen.drawError('Nothing to send (empty note).');
      this._waitForAnyKey(() => {
        editor.mode = 'NORMAL';
        editor.commandBuf = '';
        editor.render();
      });
      return;
    }

    const agents = Tmux.findAgentPanes();
    if (agents.length === 0) {
      this.screen.drawError('No AI agent pane found in this window.');
      this._waitForAnyKey(() => {
        editor.mode = 'NORMAL';
        editor.commandBuf = '';
        editor.render();
      });
      return;
    }

    // Check hooks binding — prompt if never asked (only for claude agents)
    const claudeAgents = agents.filter(a => a.type === 'claude');
    const hasClaude = claudeAgents.length > 0;
    if (hasClaude && this._config.hooks.claude.bound === null) {
      if (agents.length === 1) {
        this._pendingSend = { editor, paneId: agents[0].id, label: agents[0].label };
      } else {
        // For multiple agents, we'll resolve after selection
        this._pendingSend = null;
        this._selectAgents = agents;
        this._selectEditor = editor;
        this._selectContent = content;
      }
      this._showHooksPrompt();
      return;
    }

    if (agents.length === 1) {
      this._doSend(editor, agents[0].id, agents[0].label, agents[0].type);
    } else {
      this.state = AppState.SELECT;
      this._selectAgents = agents;
      this._selectEditor = editor;
      this._selectContent = content;
      this._renderSelector();
    }
  }

  private _showHooksPrompt(): void {
    this.state = AppState.CONFIRM;
    this.screen.drawConfirm('Enable Claude Code hooks for session tracking? (y/n)');
  }

  private _handleConfirm(key: string): void {
    if (key === 'y' || key === 'Y') {
      this._installHooks();
      setHooksBound('claude', true);
      this._hooksBound = true;
      this._config.hooks.claude.bound = true;
      this.screen.drawSuccess('Hooks enabled. Session tracking active.');
    } else if (key === 'n' || key === 'N') {
      setHooksBound('claude', false);
      this._config.hooks.claude.bound = false;
      this._hooksBound = false;
      this.screen.drawCommandLine('');
    } else {
      return;
    }

    this.state = AppState.EDITOR;

    if (this._pendingSend) {
      const { editor, paneId, label } = this._pendingSend;
      this._pendingSend = null;
      this._doSend(editor, paneId, label, 'claude');
    } else if (this._selectEditor && this._selectAgents.length > 1) {
      this.state = AppState.SELECT;
      this._selectIdx = 0;
      this._renderSelector();
    }
  }

  private _renderSelector(): void {
    const agents = this._selectAgents;
    // Clear content area
    for (let r = 2; r <= this.screen.rows - 2; r++) {
      this.screen.clearRow(r);
    }
    // Title for selector
    const titleRow = Math.floor((this.screen.rows - 2 - agents.length) / 2) + 1;
    this.screen.writeAt(titleRow, 1, `${ANSI.bold}Send to which agent?${ANSI.reset}`);
    // Agent list
    for (let i = 0; i < agents.length; i++) {
      const row = titleRow + 1 + i;
      const cursor = i === this._selectIdx ? `${ANSI.fg.cyan}>${ANSI.reset}` : ' ';
      const highlight = i === this._selectIdx ? ANSI.bold : '';
      const dimRestore = i === this._selectIdx ? ANSI.reset : ANSI.reset;
      this.screen.writeAt(row, 1,
        `${cursor} ${ANSI.bold}${ANSI.fg.cyan}${agents[i].index}${ANSI.reset}) ${highlight}${agents[i].label}${dimRestore} ${ANSI.dim}(${agents[i].id})${ANSI.reset}`
      );
    }
    this.screen.drawStatusBar('SELECT', 'j/k:move  Enter:select  Esc:cancel');
    this.screen.drawCommandLine('');
    this.screen.hideCursor();
  }

  private _handleSelectKey(key: string): void {
    if (key === '\x1b') {
      // Cancel — return to NORMAL mode
      this.state = AppState.EDITOR;
      if (this._selectEditor) {
        this._selectEditor.mode = 'NORMAL';
        this._selectEditor.commandBuf = '';
        this._selectEditor.render();
      }
      return;
    }
    // j / down — move down
    if (key === 'j' || key === '\x1b[B') {
      this._selectIdx = (this._selectIdx + 1) % this._selectAgents.length;
      this._renderSelector();
      return;
    }
    // k / up — move up
    if (key === 'k' || key === '\x1b[A') {
      this._selectIdx = (this._selectIdx - 1 + this._selectAgents.length) % this._selectAgents.length;
      this._renderSelector();
      return;
    }
    // Enter — confirm selection
    if (key === '\r') {
      const agent = this._selectAgents[this._selectIdx];
      this.state = AppState.EDITOR;
      if (this._selectEditor) {
        this._doSend(this._selectEditor, agent.id, agent.label, agent.type);
      }
      return;
    }
    // Numeric — select by pane index
    const num = parseInt(key, 10);
    if (!isNaN(num)) {
      const agent = this._selectAgents.find(a => a.index === num);
      if (agent) {
        this.state = AppState.EDITOR;
        if (this._selectEditor) {
          this._doSend(this._selectEditor, agent.id, agent.label, agent.type);
        }
      }
    }
  }

  private _tryLinkSessions(): void {
    if (!this._hooksBound) return;
    const notes = this.store.listNotes();
    for (const note of notes) {
      if (note.sentToPane && !note.sessionId) {
        const sessionId = Tmux.getSessionId(note.sentToPane);
        if (sessionId) {
          this.store.linkSession(note.id, sessionId);
        }
      }
    }
  }

  private _installHooks(): void {
    const hookScript = this._resolveHookScript();
    if (!hookScript) return;

    const settingsPath = path.join(os.homedir(), '.claude', 'settings.json');
    let settings: Record<string, unknown>;
    try {
      settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    } catch {
      settings = {};
    }
    if (!settings.hooks || typeof settings.hooks !== 'object') {
      settings.hooks = {};
    }
    const hooks = settings.hooks as Record<string, unknown[]>;
    if (!hooks.UserPromptSubmit) hooks.UserPromptSubmit = [];

    const command = `${hookScript} UserPromptSubmit`;
    const alreadyInstalled = hooks.UserPromptSubmit.some((entry: unknown) => {
      if (typeof entry !== 'object' || entry === null) return false;
      const e = entry as Record<string, unknown>;
      if (!Array.isArray(e.hooks)) return false;
      return e.hooks.some((h: unknown) => {
        if (typeof h !== 'object' || h === null) return false;
        return (h as Record<string, unknown>).command === command;
      });
    });

    if (!alreadyInstalled) {
      hooks.UserPromptSubmit.push({
        matcher: '',
        hooks: [{ type: 'command', command, async: true }],
      });
      fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2), 'utf8');
    }
  }

  private _resolveHookScript(): string | null {
    for (const rel of ['../hooks/set-agent-session-id.sh', '../../hooks/set-agent-session-id.sh']) {
      const candidate = path.resolve(__dirname, rel);
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  }

  private _doSend(editor: Editor, paneId: string, label: string, agentType: AgentType): void {
    const content = editor.content.trim();
    const ok = Tmux.sendToPane(paneId, content);
    if (ok) {
      if (editor.noteId) {
        const sessionId = (this._hooksBound && agentType === 'claude') ? Tmux.getSessionId(paneId) : null;
        this.store.markSent(editor.noteId, paneId, sessionId, agentType);
      }
      this.screen.drawSuccess(`Sent to ${label}. Press Enter to continue.`);
      this._waitForEnter(() => {
        editor.mode = 'NORMAL';
        editor.commandBuf = '';
        editor.render();
      });
    } else {
      this.screen.drawError(`Failed to send to ${label}.`);
      this._waitForAnyKey(() => {
        editor.mode = 'NORMAL';
        editor.commandBuf = '';
        editor.render();
      });
    }
  }

  private _waitForAnyKey(callback: () => void): void {
    this.state = AppState.WAIT_KEY;
    this._waitCallback = callback;
  }

  private _waitForEnter(callback: () => void): void {
    this.state = AppState.WAIT_KEY;
    this._waitCallback = callback;
    this._waitEnterOnly = true;
  }

  // --- STT Recording ---

  private _startRecording(editor: Editor): void {
    const model = getDefaultModel();
    if (!model) {
      this.screen.drawError('No STT model. Run: note stt install <url>');
      this._waitForAnyKey(() => {
        editor.mode = 'NORMAL';
        editor.commandBuf = '';
        editor.render();
      });
      return;
    }

    const recorderTool = detectRecorder();
    if (!recorderTool) {
      this.screen.drawError('No recording tool. Install sox, arecord, or ffmpeg.');
      this._waitForAnyKey(() => {
        editor.mode = 'NORMAL';
        editor.commandBuf = '';
        editor.render();
      });
      return;
    }

    try {
      this._recording = startRecording();
    } catch (e: unknown) {
      this.screen.drawError(`Recording failed: ${e instanceof Error ? e.message : e}`);
      this._waitForAnyKey(() => {
        editor.mode = 'NORMAL';
        editor.commandBuf = '';
        editor.render();
      });
      return;
    }

    this._recordingStart = Date.now();
    this._recordingMode = editor.mode;
    this.state = AppState.RECORDING;

    const defaultModel = getDefaultModel();
    const modelLabel = defaultModel
      ? `${defaultModel.backend}:${defaultModel.name}`
      : 'no model';

    const MAX_SECS = 60;
    // Timer updates command line every 1s, auto-stops at MAX_SECS
    this._recordingTimer = setInterval(() => {
      if (this.state !== AppState.RECORDING) return;
      const elapsed = Math.floor((Date.now() - this._recordingStart) / 1000);
      if (elapsed >= MAX_SECS) {
        this._stopRecording();
        return;
      }
      const warning = elapsed >= MAX_SECS - 5;
      const timeStr = warning
        ? `${ANSI.fg.yellow}${elapsed}s${ANSI.reset}`
        : `${elapsed}s`;
      this.screen.drawCommandLine(` [${modelLabel}] ${getRecorderLabel(recorderTool)} ${timeStr}`);
    }, 1000);

    this.screen.drawStatusBar('RECORDING', 'Enter:stop  Esc:cancel');
    this.screen.drawCommandLine(` [${modelLabel}] ${getRecorderLabel(recorderTool)} 0s`);
    this.screen.hideCursor();
  }

  private _stopRecording(): void {
    if (!this._recording) return;
    const audioPath = this._recording.outputPath;
    if (this._recordingTimer) {
      clearInterval(this._recordingTimer);
      this._recordingTimer = null;
    }

    this.screen.drawCommandLine(' Transcribing...');
    this.screen.drawStatusBar('STT', 'Processing...');

    // Wait for recorder process to exit before transcribing (WAV flush)
    this._recording.stop(() => this._runTranscription(audioPath));
    this._recording = null;
  }

  private _runTranscription(audioPath: string): void {
    const model = getDefaultModel()!;
    const adapter = getAdapter(model.backend);

    let result: TranscriptionResult;
    try {
      result = adapter!.transcribe(audioPath, model);
    } catch (e: unknown) {
      this.screen.drawError(`Transcription failed: ${e instanceof Error ? e.message : e}`);
      this._waitForAnyKey(() => this._cancelRecording());
      return;
    }

    // Clean up temp audio file
    try {
      const { unlinkSync } = fs;
      unlinkSync(audioPath);
    } catch { /* ignore */ }

    if (result.error || !result.text.trim()) {
      this.screen.drawError(result.error || 'No speech detected.');
      this._waitForAnyKey(() => this._cancelRecording());
      return;
    }

    this._sttPreviewText = result.text;
    this._sttPreviewEditor = this.currentView as Editor;
    this._sttPreviewMode = this._recordingMode;
    this.state = AppState.STT_PREVIEW;

    // Show preview on command line (truncated to screen width)
    const preview = result.text.length > this.screen.cols - 4
      ? result.text.slice(0, this.screen.cols - 5) + '...'
      : result.text;
    this.screen.drawStatusBar('STT PREVIEW', 'Enter:insert  Esc:cancel');
    this.screen.drawCommandLine(` ${ANSI.fg.gray}${preview}${ANSI.reset}`);
    this.screen.hideCursor();
  }

  private _cancelRecording(): void {
    if (this._recording) {
      this._recording.stop();
      // Clean up temp file
      try { fs.unlinkSync(this._recording.outputPath); } catch { /* ignore */ }
      this._recording = null;
    }
    if (this._recordingTimer) {
      clearInterval(this._recordingTimer);
      this._recordingTimer = null;
    }
    this.state = AppState.EDITOR;
    if (this.currentView instanceof Editor) {
      this.currentView.mode = this._recordingMode as 'NORMAL' | 'INSERT' | 'COMMAND' | 'FILE_SELECT';
      this.currentView.commandBuf = '';
      this.currentView.render();
    }
  }

  private _handleRecordingKey(key: string): void {
    if (key === '\r') {
      this._stopRecording();
    } else if (key === '\x1b') {
      this._cancelRecording();
    }
  }

  private _handleSttPreviewKey(key: string): void {
    if (key === '\r') {
      // Confirm: insert text at cursor
      const editor = this._sttPreviewEditor;
      if (editor) {
        editor.mode = this._sttPreviewMode as 'NORMAL' | 'INSERT' | 'COMMAND' | 'FILE_SELECT';
        // Switch to INSERT mode before inserting, then back to previous mode
        if (editor.mode === 'NORMAL') {
          editor.mode = 'INSERT';
        }
        editor.insertTextAtCursor(this._sttPreviewText);
        if (this._sttPreviewMode === 'NORMAL') {
          editor.mode = 'NORMAL';
        }
        editor.commandBuf = '';
        editor.render();
      }
      this._sttPreviewText = '';
      this._sttPreviewEditor = null;
      this.state = AppState.EDITOR;
    } else if (key === '\x1b') {
      // Cancel: discard
      const editor = this._sttPreviewEditor;
      if (editor) {
        editor.mode = this._sttPreviewMode as 'NORMAL' | 'INSERT' | 'COMMAND' | 'FILE_SELECT';
        editor.commandBuf = '';
        editor.render();
      }
      this._sttPreviewText = '';
      this._sttPreviewEditor = null;
      this.state = AppState.EDITOR;
    }
  }

  // --- STT Model Selector ---

  private _showSttModelSelector(editor: Editor): void {
    const models = getInstalledModels();
    if (models.length === 0) {
      this.screen.drawError('No STT models installed. Run: note stt install <url>');
      this._waitForAnyKey(() => {
        editor.mode = 'NORMAL';
        editor.commandBuf = '';
        editor.render();
      });
      return;
    }
    if (models.length === 1) {
      // Only one model, nothing to select
      this.screen.drawSuccess(`Only one model: ${models[0].name}`);
      this._waitForAnyKey(() => {
        editor.mode = 'NORMAL';
        editor.commandBuf = '';
        editor.render();
      });
      return;
    }

    this._sttSelectEditor = editor;
    this._sttSelectIdx = 0;
    this.state = AppState.STT_SELECT;
    this._renderSttModelSelector();
  }

  private _renderSttModelSelector(): void {
    const models = getInstalledModels();
    const config = require('./stt/registry').loadModelsConfig();

    for (let r = 2; r <= this.screen.rows - 2; r++) {
      this.screen.clearRow(r);
    }

    const titleRow = Math.floor((this.screen.rows - 2 - models.length) / 2) + 1;
    this.screen.writeAt(titleRow, 1, `${ANSI.bold}Select STT Model${ANSI.reset}`);

    for (let i = 0; i < models.length; i++) {
      const row = titleRow + 1 + i;
      const cursor = i === this._sttSelectIdx ? `${ANSI.fg.cyan}>${ANSI.reset}` : ' ';
      const highlight = i === this._sttSelectIdx ? ANSI.bold : '';
      const isDefault = models[i].id === config.defaultModel ? ' [default]' : '';
      const sizeMB = (models[i].sizeBytes / 1024 / 1024).toFixed(0);
      this.screen.writeAt(row, 1,
        `${cursor} ${ANSI.fg.cyan}${i + 1}${ANSI.reset}) ${highlight}${models[i].name}${ANSI.reset}${ANSI.dim} (${models[i].backend} ${sizeMB}MB)${isDefault}${ANSI.reset}`
      );
    }

    this.screen.drawStatusBar('SELECT', 'j/k:navigate  Enter:select  Esc:cancel');
    this.screen.drawCommandLine('');
    this.screen.hideCursor();
  }

  private _handleSttSelectKey(key: string): void {
    const models = getInstalledModels();
    if (key === '\x1b') {
      this.state = AppState.EDITOR;
      if (this._sttSelectEditor) {
        this._sttSelectEditor.mode = 'NORMAL';
        this._sttSelectEditor.commandBuf = '';
        this._sttSelectEditor.render();
      }
      return;
    }
    if (key === 'j' || key === '\x1b[B') {
      this._sttSelectIdx = (this._sttSelectIdx + 1) % models.length;
      this._renderSttModelSelector();
      return;
    }
    if (key === 'k' || key === '\x1b[A') {
      this._sttSelectIdx = (this._sttSelectIdx - 1 + models.length) % models.length;
      this._renderSttModelSelector();
      return;
    }
    if (key === '\r') {
      const model = models[this._sttSelectIdx];
      const { setDefaultModel } = require('./stt/registry');
      setDefaultModel(model.id);
      this.state = AppState.EDITOR;
      if (this._sttSelectEditor) {
        this._sttSelectEditor.mode = 'NORMAL';
        this._sttSelectEditor.commandBuf = '';
        this._sttSelectEditor.render();
      }
      this.screen.drawSuccess(`Default model: ${model.name}`);
      this._waitForAnyKey(() => {
        if (this._sttSelectEditor) {
          this._sttSelectEditor.render();
        }
      });
    }
  }

  private _quit(): never {
    this.running = false;
    this.screen.destroy();
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
    process.exit(0);
  }
}
