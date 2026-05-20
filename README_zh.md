# tmux-agent-cli-note

[English](README.md)

一个运行在 tmux 中的 vim 风格头脑风暴笔记工具。编写笔记后，可直接发送到同一 tmux 窗口中的 AI CLI（Claude Code、OpenCode、Codex 等）。

## 特性

- **Vim 风格模态编辑器** — NORMAL / INSERT / COMMAND 三种模式，按键习惯与 vim 一致
- **按目录管理笔记** — 每个工作目录下的 `.note/notes.json` 独立存储
- **多 AI CLI 支持** — 自动检测同窗口所有 AI CLI pane，多个时弹出选择器
- **中文友好** — 正确处理 CJK 字符的显示宽度和光标移动
- **零 Node.js 依赖** — STT 后端使用可选外部工具（Python、Swift、whisper-cli）
- **会话追踪** — 通过 tmux hooks 将笔记关联到 Claude Code 会话，列表中显示会话状态
- **语音转文字 (STT)** — 支持 6 种后端（whisper-cpp、faster-whisper、SenseVoice、Paraformer、Vosk、macOS Speech），在编辑器中直接录音和转写

## 环境要求

- tmux 3.0+
- Node.js 18+
- 必须在 tmux 会话中运行

## 安装

```bash
npm install -g tmux-agent-cli-note
```

## 命令

### `note update` — 自动更新

```bash
note update
```

检查最新版本并自动更新。

### `note setup-hooks` — 安装 Claude Code hooks

```bash
note setup-hooks
```

安装 SessionStart hook 到 `~/.claude/settings.json`，启用会话追踪功能。该 hook 会将 Claude Code 会话 ID 写入 tmux pane 选项，使笔记能关联到具体会话。

### `note stt` — 管理 STT（语音转文字）模型

```bash
note stt install <url> [--backend <后端>] [--language <语言>]
note stt list
note stt remove <id>
note stt default <id>
note stt language [<code>]
note stt check
```

| 子命令 | 说明 |
|--------|------|
| `install` | 从 URL 下载并注册模型 |
| `list` | 列出已安装模型（显示 id、后端、大小、语言；`[default]` 标记当前模型） |
| `remove <id>` | 按 id 删除模型（id 即 `list` 显示的文件名） |
| `default <id>` | 按 id 设置默认模型 |
| `language [<code>]` | 查看或设置转写语言（如 `zh-cn`、`zh-tw`、`en`、`auto`）。省略 code 显示当前值。 |
| `check` | 检查所需工具（sox/ffmpeg、whisper-cpp）是否可用 |

**示例：**

```bash
# 安装多语言模型
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin

# 安装并指定语言（zh-cn = 简体，zh-tw = 繁体）
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin --language zh-cn

# 列出已安装模型
note stt list
# 输出：
#   ggml-small.bin [default]
#     backend: whisper-cpp  size: 465.0MB  lang: multi

# 设置默认模型（id 即 list 显示的文件名）
note stt default ggml-small.bin

# 设置转写语言
note stt language zh-cn  # 简体中文
note stt language zh-tw  # 繁体中文
note stt language en
note stt language        # 输出：Current STT language: zh-cn
```

#### 一次性配置

**第一步 — 安装录音工具**（所有后端必需）：
```bash
brew install sox      # macOS / Linux（推荐）
sudo apt install sox  # Linux
```

**第二步 — 选择一个后端并安装：**

---

**whisper-cpp** — 本地推理，快速，macOS 支持 Metal GPU：
```bash
brew install whisper-cpp
# Linux：从 https://github.com/ggerganov/whisper.cpp 编译

# 模型（任选一个）：
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin            # 75MB
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin            # 142MB
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin           # 466MB
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin          # 1.5GB
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin  # 1.6GB
```

---

**faster-whisper** — Python，int8 量化，多语言：
```bash
pip3 install faster-whisper torchaudio torch --index-url https://download.pytorch.org/whl/cpu

# 模型（HuggingFace ID，首次推理时自动下载）：
note stt install Systran/faster-whisper-tiny    --backend faster-whisper --language multi
note stt install Systran/faster-whisper-base    --backend faster-whisper --language multi
note stt install Systran/faster-whisper-small   --backend faster-whisper --language multi
note stt install Systran/faster-whisper-medium  --backend faster-whisper --language multi
note stt install Systran/faster-whisper-large-v3 --backend faster-whisper --language multi
```

---

**SenseVoice** — Python，中文/多语言识别效果好：
```bash
pip3 install funasr torchaudio torch --index-url https://download.pytorch.org/whl/cpu

note stt install iic/SenseVoiceSmall --backend sensevoice --language multi
```

---

**Paraformer** — Python，中文优化：
```bash
pip3 install funasr torchaudio torch --index-url https://download.pytorch.org/whl/cpu

note stt install iic/paraformer-zh --backend paraformer --language zh-cn
```

---

**Vosk** — Python，完全离线，无需 GPU：
```bash
pip3 install vosk

# 模型（zip 文件，自动解压）：
note stt install https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip --language en   # 40MB
note stt install https://alphacephei.com/vosk/models/vosk-model-cn-0.22.zip --language zh-cn         # 1.6GB
```

---

**macOS Speech** — 苹果设备端语音识别，无需下载模型：
```bash
xcode-select --install  # 如果 swift 未安装则执行

# 注册语言：
note stt install macos-en    --backend macos-speech --language en
note stt install macos-zh-cn --backend macos-speech --language zh-cn
note stt install macos-zh-tw --backend macos-speech --language zh-tw
```

---

**第三步 — 验证：**
```bash
note stt check
```

#### 支持的后端

| 后端 | 文件格式 | 依赖 |
|------|---------|------|
| **whisper-cpp** | `.bin` / `.gguf` | `whisper-cli` 二进制 |
| **faster-whisper** | HuggingFace ID | Python `faster-whisper` + `torch` |
| **SenseVoice** | HuggingFace ID | Python `funasr` + `torch` + `torchaudio` |
| **Paraformer** | HuggingFace ID | Python `funasr` + `torch` + `torchaudio` |
| **Vosk** | `.zip` | Python `vosk` |
| **macOS Speech** | — | `swift`（Xcode CLT），仅 macOS |

## 使用方法

在 tmux pane 中运行：

```bash
note
```

### 模式说明

| 模式 | 说明 |
|------|------|
| NORMAL | 默认模式，用于导航和切换模式 |
| INSERT | 自由输入文本，按 `Esc` 返回 NORMAL |
| COMMAND | 输入 `:` 后进入命令模式，按 `Enter` 执行 |
| LIST | 浏览当前目录所有笔记 |
| SELECT | 选择发送目标 AI CLI（检测到多个时出现） |
| RECORDING | 正在录音（STT） |
| STT PREVIEW | 预览转写文字，确认后插入 |

### NORMAL 模式快捷键

| 按键 | 操作 |
|------|------|
| `i` | 进入 INSERT 模式 |
| `:` | 进入 COMMAND 模式 |
| `q` | 退出编辑器，返回列表 |
| `h` `j` `k` `l` | 左 / 下 / 上 / 右移动光标 |
| `x` | 删除光标处字符 |
| `dd` | 删除当前行 |
| `g` | 跳到顶部 |
| `G` | 跳到底部 |
| `a` | 在光标后追加，进入 INSERT |
| `A` | 在行尾追加，进入 INSERT |
| `o` | 在下方新建行，进入 INSERT |
| `O` | 在上方新建行，进入 INSERT |
| `;r` | 开始语音录音（STT） |
| `Ctrl+D` / `Ctrl+U` | 向下 / 向上翻半页 |
| `Ctrl+F` / `Ctrl+B` | 向下 / 向上翻整页 |
| `PageDown` / `PageUp` | 向下 / 向上翻整页 |
| `?` | 显示帮助覆盖层 |

### INSERT 模式快捷键

| 按键 | 操作 |
|------|------|
| `Esc` | 返回 NORMAL 模式 |
| `Ctrl+R` | 开始语音录音（STT） |
| `Ctrl+D` / `Ctrl+U` | 向下 / 向上翻半页 |
| `Ctrl+F` / `Ctrl+B` | 向下 / 向上翻整页 |
| `PageDown` / `PageUp` | 向下 / 向上翻整页 |

### COMMAND 模式命令

| 命令 | 操作 |
|------|------|
| `:s` | 发送笔记内容到 AI CLI pane |
| `:q` | 退出编辑器 |
| `:w` | 保存笔记 |
| `:ls` | 返回笔记列表 |
| `:stt` | 开始语音录音（STT） |
| `:stt-models` | 选择默认 STT 模型 |

### 文件引用（`@@`）

INSERT 模式下输入 `@@` 打开文件选择器。浏览项目目录并插入带 `@` 前缀的文件或目录路径。

| 按键 | 操作 |
|------|------|
| `j` / `k` | 上下移动选择 |
| `Enter` / `l` | 进入目录 / 选择文件 |
| `Tab` | 选择当前条目（文件或目录） |
| `h` / `Backspace` | 返回上级目录 |
| `Esc` | 取消，返回编辑器 |

选中的路径以 `@path/to/file` 格式插入。退格删除到 `@path/` 的 `/` 时，自动重新打开选择器并定位到该目录。

### LIST 模式快捷键

| 按键 | 操作 |
|------|------|
| `j` / `k` | 上下移动选择 |
| `↵` | 打开选中笔记 |
| `n` | 新建笔记 |
| `d` | 删除选中笔记（需确认） |
| `q` | 退出 |

### 发送流程

1. NORMAL 模式下按 `:s`
2. 自动检测当前 tmux 窗口中的 AI CLI pane
3. **只有一个** — 直接发送
4. **有多个** — 弹出选择器，按数字选择，`Esc` 取消
5. 首次发送到 Claude Code pane 时，会提示是否启用 hooks 进行会话追踪
   - 按 `y` 安装 hook（也可手动运行 `note setup-hooks`）
   - 按 `n` 跳过（不再提示）

内容会粘贴到 AI CLI 的输入框中，**不会自动提交**，你可以在 AI CLI 端检查编辑后再按 Enter。

### STT（语音转文字）流程

1. 按 `;r`（NORMAL）、`Ctrl+R`（INSERT）或 `:stt`（COMMAND）开始录音
2. 状态栏显示红色 `-- RECORDING --` 及已录制时间
3. 按 `Enter` 停止录音并转写，`Esc` 取消
4. 状态栏显示 `-- STT PREVIEW --` 及转写文字预览
5. 按 `Enter` 将文字插入光标位置，`Esc` 丢弃

## 数据存储

笔记按工作目录存储：

```
your-project/
└── .note/
    └── notes.json
```

示例：

```json
{
  "directory": "/path/to/your-project",
  "notes": [
    {
      "id": "a1b2c3",
      "content": "头脑风暴文本...",
      "createdAt": "2026-04-14T16:00:00Z",
      "updatedAt": "2026-04-14T16:05:00Z",
      "sentAt": "2026-04-14T16:10:00Z",
      "sentToPane": "%5",
      "sessionId": "abc123-def456"
    }
  ]
}
```

## 本地开发

```bash
# 安装依赖
npm install

# 使用 tsx 直接运行（无需编译）
npm run dev

# 带参数运行
npm run dev:args -- update

# 编译后运行
npm run dev:build

# 仅类型检查
npm run typecheck
```

| 脚本 | 说明 |
|------|------|
| `npm run dev` | 用 tsx 直接运行入口（跳过编译） |
| `npm run dev:args` | 同上，方便传参 |
| `npm run dev:build` | 先 tsc 编译，再运行产物 |
| `npm run build` | 编译 TypeScript 到 dist/ |
| `npm run typecheck` | 仅类型检查，不生成文件 |

## 许可证

MIT
