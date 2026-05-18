# STT (语音转文字) 功能实现计划

## Context

note 是一个 vim-like TUI 笔记工具，用于 tmux 环境下的 AI CLI 用户。用户希望在 note 中集成语音转文字功能，支持从 HuggingFace 下载任意 STT 模型，在普通 PC 上离线运行。

核心约束：
- 项目零运行时依赖，STT 是可选功能
- 不同 STT 模型架构各异（Whisper/Vosk/Moonshine），需要通用适配器模式
- 录音和推理通过 `child_process` 调用外部工具

---

## 1. HuggingFace STT 模型调研

### 推荐模型对比

| 模型族 | 代表模型 | 大小 | CPU 速度 | 中英文 | 精度(WER) | 许可证 | 安装方式 |
|--------|---------|------|----------|--------|-----------|--------|---------|
| **whisper.cpp** | small | 466MB | 4x 实时 | 99种语言 | 3.4%/7% | MIT | C 二进制 |
| **whisper.cpp** | medium | 1.5GB | 2x 实时 | 99种语言 | 2.9%/5% | MIT | C 二进制 |
| **faster-whisper** | small (int8) | ~500MB | 6x 实时 | 99种语言 | 3.5%/7% | MIT | Python pip |
| **Vosk** | small-cn | 42MB | 10x+ | 中文 | 23% | Apache | Python/Node |
| **Vosk** | cn (大) | 1.3GB | 8x+ | 中文 | 14% | Apache | Python/Node |
| **Moonshine** | base | 237MB | 20x+ | 英文为主 | - | MIT | Python |

**结论**: whisper.cpp 是综合最优解（精度高、多语言、Mac Metal 加速）。Vosk 是超轻量备选。

### 技术选型

- **推理引擎**: whisper.cpp (C 二进制，无需 Python) 作为主要后端
- **备选后端**: 通过适配器模式支持 faster-whisper (Python)、Vosk 等
- **录音工具**: sox (跨平台) / arecord (Linux) / ffmpeg (macOS fallback)
- **模型存储**: `~/.note/models/`
- **模型注册**: `~/.note-models.json`

---

## 2. 架构设计

### 新增文件

```
src/
  stt/
    types.ts          -- STT 类型定义
    registry.ts       -- 适配器注册、模型解析
    adapters/
      base.ts         -- 适配器接口定义
      whisper-cpp.ts  -- whisper.cpp 适配器
      vosk.ts         -- Vosk 适配器（后续）
    recorder.ts       -- 录音工具检测和 spawn
    model-manager.ts  -- 安装/列表/删除/设置默认模型
    recording-ui.ts   -- 录音状态 UI 渲染
    cli.ts            -- CLI 子命令分发
```

### 适配器接口

```typescript
interface SttAdapter {
  readonly backend: string;
  readonly requiredTools: string[];
  isAvailable(): boolean;
  transcribe(audioPath: string, model: SttModelMeta): TranscriptionResult;
  modelFileExtension(): string;
}
```

每个适配器是一个满足接口的普通对象，通过 `execSync`/`spawn` 调用对应外部工具。

### 模型元数据

```typescript
interface SttModelMeta {
  id: string;           // 唯一 ID
  name: string;         // 显示名
  backend: string;      // whisper-cpp | vosk | ...
  sourceUrl: string;    // HuggingFace 下载 URL
  filePath: string;     // 本地模型文件路径
  installedAt: string;
  sizeBytes: number;
  language?: string;    // zh | en | multi
}
```

### 配置扩展

`~/.note-models.json`（独立于主配置，因为模型是全局的）:
```json
{
  "defaultModel": "ggml-small.bin",
  "models": [...]
}
```

---

## 3. CLI 命令

```bash
note stt install <url>    # 从 HuggingFace URL 下载并注册模型
note stt list             # 列出已安装模型
note stt remove <id>      # 删除模型
note stt default <id>     # 设置默认模型
note stt check            # 检查可用工具（录音、推理引擎）
```

安装时自动检测文件类型（.gguf/.bin → whisper.cpp，.zip → vosk），也支持 `--backend` 手动指定。

---

## 4. UX 设计（已确认）

### 4.1 录音触发方式：快捷键 + 命令

- NORMAL 模式: `;r`（分号前缀 + r，沿用 dd/yy 的双键序列模式，新增 `pendingSemicolon` flag）
- INSERT 模式: `Ctrl+R` (`\x12`)
- COMMAND 模式: `:stt`

### 4.2 录音状态显示：状态栏 + 计时器

- 状态栏显示 `-- RECORDING --`（红色粗体，类似 INSERT 是绿色）
- 命令行显示录音工具和计时（"Recording via sox... 3.2s"）
- 每 500ms `setInterval` 更新计时
- 简洁，不遮挡编辑内容

### 4.3 转写结果插入：预览后确认

转写完成后进入新的 `AppState.STT_PREVIEW` 状态：
- 命令行显示转写文本预览（截断至屏幕宽度，灰色文字）
- 状态栏显示 `-- STT PREVIEW --`
- **Enter**: 确认插入 → 在光标位置插入文字，恢复之前的编辑器模式
- **Esc**: 取消 → 丢弃转写结果，恢复之前的编辑器模式
- 新增 `AppState.STT_PREVIEW` 和对应的按键分发

### 4.4 模型选择 UI

多个模型时，`:stt-models` 命令触发选择界面，沿用 `_renderSelector` 模式:
```
  Select STT Model

  > 1) Whisper Small (Multilingual) [default]
    2) Vosk Chinese
    3) Whisper Medium

  j/k:navigate  Enter:select  Esc:cancel
```

---

## 5. 实现阶段

### Phase A: 基础设施
1. 创建 `src/stt/types.ts` — 类型定义
2. 创建 `src/stt/registry.ts` — 模型注册/加载/解析
3. 创建 `src/stt/adapters/base.ts` — 适配器接口
4. 创建 `src/stt/adapters/whisper-cpp.ts` — whisper.cpp 适配器
5. 创建 `src/stt/model-manager.ts` — 安装/删除/列表
6. 创建 `src/stt/cli.ts` — CLI 命令分发
7. 扩展 `bin/note.ts` — 添加 `stt` 子命令

### Phase B: 录音基础设施
8. 创建 `src/stt/recorder.ts` — 录音工具检测和 spawn

### Phase C: TUI 集成
9. 扩展 `src/types.ts` — AppState.RECORDING + STT_PREVIEW, EditorEvents.record
10. 扩展 `src/editor.ts` — 新按键绑定 (`;r`/`Ctrl+R`/`:stt`) + `insertTextAtCursor`
11. 创建 `src/stt/recording-ui.ts` — 录音状态渲染
12. 扩展 `src/app.ts` — RECORDING/STT_PREVIEW 状态处理、录音生命周期、预览确认

### Phase D: 模型选择 UI
13. 在 `src/app.ts` 添加模型选择渲染（沿用 SELECT 模式）

### Phase E: 额外适配器
14. `src/stt/adapters/vosk.ts`
15. 后续按需添加

---

## 6. 关键修改文件

| 文件 | 改动 |
|------|------|
| `src/types.ts` | 新增 AppState.RECORDING + STT_PREVIEW, EditorEvents.record |
| `src/editor.ts` | 新增 `;r`/`Ctrl+R`/`:stt` 按键, `insertTextAtCursor()`, `pendingSemicolon` flag |
| `src/app.ts` | RECORDING/STT_PREVIEW 状态分发, `_startRecording`/`_stopRecording`/`_cancelRecording`/预览确认 |
| `bin/note.ts` | `stt` 子命令分支 |
| `src/screen.ts` | 状态栏 RECORDING/STT_PREVIEW 显示支持 |

---

## 7. 验证方案

1. `note stt check` — 检查录音工具和推理引擎可用性
2. `note stt install <url>` — 下载 whisper.cpp small 模型
3. `note stt list` — 确认模型已注册
4. 在编辑器中 `;r` 开始录音 → Enter 停止 → 确认文字插入
5. 无模型时 `;r` 显示安装提示
6. `Ctrl+R` 在 INSERT 模式触发录音
7. `:stt` 在 COMMAND 模式触发录音
8. `:stt-models` 在多模型时显示选择 UI
