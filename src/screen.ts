import type { AnsiCodes } from './types';

const ANSI: AnsiCodes = {
  clear: '\x1b[2J',
  home: '\x1b[H',
  hideCursor: '\x1b[?25l',
  showCursor: '\x1b[?25h',
  setBlockCursor: '\x1b[2 q',
  setBarCursor: '\x1b[6 q',
  resetCursorStyle: '\x1b[0 q',
  enableMouseTracking: '\x1b[?1002h\x1b[?1006h',
  disableMouseTracking: '\x1b[?1000l',
  clearLine: '\x1b[2K',
  clearLineRight: '\x1b[K',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  reset: '\x1b[0m',
  fg: {
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    cyan: '\x1b[36m',
    red: '\x1b[31m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
    magenta: '\x1b[35m',
  },
  bg: {
    reverse: '\x1b[7m',
    unreverse: '\x1b[27m',
  },
  cursorTo: (row: number, col: number) => `\x1b[${row};${col}H`,
};

export class Screen {
  rows: number;
  cols: number;
  private _handleResize: () => void;

  static readonly ANSI = ANSI;

  constructor() {
    this.rows = process.stdout.rows || 24;
    this.cols = process.stdout.columns || 80;
    this._handleResize = () => {
      this.rows = process.stdout.rows || 24;
      this.cols = process.stdout.columns || 80;
    };
    process.stdout.on('resize', this._handleResize);
  }

  init(): void {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true);
    }
    process.stdin.resume();
    process.stdin.setEncoding('utf-8');
    process.stdout.write(ANSI.hideCursor);
    process.stdout.write(ANSI.enableMouseTracking);
    process.stdout.write('\x1b[?2004h');
    this.clear();
  }

  destroy(): void {
    process.stdout.write('\x1b[?2004l');
    process.stdout.write(ANSI.disableMouseTracking);
    process.stdout.write(ANSI.resetCursorStyle);
    process.stdout.write(ANSI.showCursor);
    process.stdout.write(ANSI.reset);
    this.clear();
    process.stdout.removeListener('resize', this._handleResize);
  }

  clear(): void {
    process.stdout.write(ANSI.clear + ANSI.home);
  }

  // contentAreaHeight: rows - title(1) - status(1) - cmdline(1)
  contentHeight(): number {
    return Math.max(1, this.rows - 3);
  }

  // contentAreaWidth: cols - lineNum(3) - space(1) - margin(1)
  contentWidth(): number {
    return Math.max(10, this.cols - 5);
  }

  writeAt(row: number, col: number, text: string): void {
    process.stdout.write(ANSI.cursorTo(row, col) + ANSI.clearLineRight + text);
  }

  clearRow(row: number): void {
    process.stdout.write(ANSI.cursorTo(row, 1) + ANSI.clearLine);
  }

  drawTitleBar(dirName: string, noteCount: number): void {
    const title = `${ANSI.bold}${ANSI.fg.cyan} note ${ANSI.reset}${ANSI.dim}│${ANSI.reset} ${dirName} ${ANSI.dim}(${noteCount} notes)${ANSI.reset}`;
    this.writeAt(1, 1, title);
  }

  drawStatusBar(mode: string, hint?: string, mouseOn?: boolean, hooksBound?: boolean, position?: string): void {
    const row = this.rows - 1;
    let modeLabel = '';
    if (mode === 'INSERT') {
      modeLabel = `${ANSI.fg.green}${ANSI.bold} -- INSERT --${ANSI.reset}`;
    } else if (mode === 'NORMAL') {
      modeLabel = `${ANSI.fg.yellow} -- NORMAL --${ANSI.reset}`;
    } else if (mode === 'COMMAND') {
      modeLabel = `${ANSI.fg.cyan} -- COMMAND --${ANSI.reset}`;
    } else if (mode === 'LIST') {
      modeLabel = `${ANSI.fg.cyan} -- LIST --${ANSI.reset}`;
    } else if (mode === 'FILE_SELECT') {
      modeLabel = `${ANSI.fg.magenta}${ANSI.bold} -- FILE PICKER --${ANSI.reset}`;
    } else if (mode === 'RECORDING') {
      modeLabel = `${ANSI.fg.red}${ANSI.bold} -- RECORDING --${ANSI.reset}`;
    } else if (mode === 'STT PREVIEW') {
      modeLabel = `${ANSI.fg.cyan}${ANSI.bold} -- STT PREVIEW --${ANSI.reset}`;
    }
    const hintText = hint ? `${ANSI.dim}${hint}${ANSI.reset}` : '';
    const posLabel = position ? `  ${ANSI.dim}${position}${ANSI.reset}` : '';
    let mouseLabel = '';
    if (mouseOn === true) {
      mouseLabel = `  ${ANSI.fg.green}Mouse:ON${ANSI.reset}`;
    } else if (mouseOn === false) {
      mouseLabel = `  ${ANSI.dim}Mouse:OFF${ANSI.reset}`;
    }
    let hooksLabel = '';
    if (hooksBound === true) {
      hooksLabel = `  ${ANSI.fg.green}Hooks:ON${ANSI.reset}`;
    } else if (hooksBound === false) {
      hooksLabel = `  ${ANSI.dim}Hooks:OFF${ANSI.reset}`;
    }
    const content = modeLabel + '  ' + hintText + posLabel + mouseLabel + hooksLabel;
    this.writeAt(row, 1, content);
  }

  drawHelpPanel(lines: string[]): void {
    const innerW = Math.min(this.cols - 6, 56);
    const innerH = Math.min(this.rows - 4, lines.length);
    const startRow = Math.max(2, Math.floor((this.rows - innerH - 2) / 2));
    const startCol = Math.max(2, Math.floor((this.cols - innerW - 2) / 2));
    this.writeAt(startRow, startCol,
      ANSI.dim + '┌─ Help ' + '─'.repeat(Math.max(0, innerW - 6)) + '┐' + ANSI.reset);
    for (let i = 0; i < innerH; i++) {
      const text = (lines[i] || '').padEnd(innerW).slice(0, innerW);
      this.writeAt(startRow + 1 + i, startCol,
        ANSI.dim + '│' + ANSI.reset + text + ANSI.dim + '│' + ANSI.reset);
    }
    this.writeAt(startRow + 1 + innerH, startCol,
      ANSI.dim + '└' + '─'.repeat(innerW) + '┘' + ANSI.reset);
  }

  drawCommandLine(text?: string): void {
    const row = this.rows;
    this.writeAt(row, 1, text || '');
  }

  drawConfirm(message: string): void {
    const row = this.rows;
    const text = `${ANSI.fg.yellow}${message}${ANSI.reset}`;
    this.writeAt(row, 1, text);
  }

  drawError(message: string): void {
    const row = this.rows;
    const text = `${ANSI.fg.red}${message}${ANSI.reset}`;
    this.writeAt(row, 1, text);
  }

  drawSuccess(message: string): void {
    const row = this.rows;
    const text = `${ANSI.fg.green}${message}${ANSI.reset}`;
    this.writeAt(row, 1, text);
  }

  moveCursor(row: number, col: number): void {
    process.stdout.write(ANSI.cursorTo(row, col));
    process.stdout.write(ANSI.showCursor);
  }

  hideCursor(): void {
    process.stdout.write(ANSI.hideCursor);
  }

  setBlockCursor(): void {
    process.stdout.write(ANSI.setBlockCursor);
  }

  setBarCursor(): void {
    process.stdout.write(ANSI.setBarCursor);
  }
}

export { ANSI };
