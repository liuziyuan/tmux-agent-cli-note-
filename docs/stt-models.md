# STT 模型参考

## 适配器一览

| 适配器 | backend 标识 | 依赖 | 安装方式 |
|--------|-------------|------|---------|
| WhisperCppAdapter | `whisper-cpp` | `whisper-cli` 二进制 | 下载 `.bin` / `.gguf` |
| SenseVoiceAdapter | `sensevoice` | `python3` + `funasr` | HF 模型 ID，funasr 自动下载 |
| FasterWhisperAdapter | `faster-whisper` | `python3` + `faster_whisper` | HF 模型 ID 或简写（`small`），自动下载 |
| VoskAdapter | `vosk` | `python3` + `vosk` | 下载 `.zip`，安装时自动解压 |
| ParaformerAdapter | `paraformer` | `python3` + `funasr` | HF 模型 ID，funasr 自动下载 |
| MacOSSpeechAdapter | `macos-speech` | `swift`（macOS 内置） | 无需下载，注册占位符即可 |

---

## whisper-cpp 适配器

**文件格式**：`.bin` / `.gguf`  
**模型来源**：`https://huggingface.co/ggerganov/whisper.cpp/resolve/main/<文件名>`

### 标准模型（多语言，含中文）

| 模型 | 大小 | 安装命令 |
|------|------|---------|
| ggml-tiny.bin | 39 MB | `note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin` |
| ggml-base.bin | 142 MB | `note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin` |
| ggml-small.bin | 466 MB | `note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin` |
| ggml-medium.bin | 1.5 GB | `note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin` |
| ggml-large-v3.bin | 2.9 GB | `note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3.bin` |
| ggml-large-v3-turbo.bin | 809 MB | `note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin` |

### 英文专用模型（不支持中文，但更快）

| 模型 | 大小 |
|------|------|
| ggml-tiny.en.bin | 39 MB |
| ggml-base.en.bin | 142 MB |
| ggml-small.en.bin | 466 MB |
| ggml-medium.en.bin | 1.5 GB |

### 量化模型（更小，精度略降）

| 模型 | 大小 |
|------|------|
| ggml-small-q5_1.bin | ~190 MB |
| ggml-medium-q5_0.bin | ~515 MB |
| ggml-large-v3-turbo-q5_0.bin | ~547 MB |

### 安装 whisper-cli

```bash
brew install whisper-cpp   # macOS（自带 Metal GPU 加速）
# Linux：https://github.com/ggerganov/whisper.cpp
```

---

## sensevoice 适配器

**文件格式**：无（funasr 自动管理模型缓存）

| 模型 ID | 大小 | 语言 | 特点 |
|---------|------|------|------|
| FunAudioLLM/SenseVoiceSmall | ~250 MB | 中/英/日/韩/粤 | 速度快，中文准确率高 |

```bash
pip install funasr
note stt install FunAudioLLM/SenseVoiceSmall --backend sensevoice --language zh-cn
```

---

## faster-whisper 适配器

**文件格式**：无（huggingface_hub 自动管理缓存）  
**模型标识**：大小简写（`tiny` `base` `small` `medium` `large-v3`）或 HF 路径

| 模型 ID | 等效大小 | 特点 |
|---------|---------|------|
| `small` | ~466 MB | 推荐起点，比 whisper-cpp small 快 4× |
| `medium` | ~1.5 GB | 中文精度提升明显 |
| `large-v3` | ~2.9 GB | 最高精度 |
| `Systran/faster-whisper-large-v3` | ~2.9 GB | 同 large-v3，HF 完整路径形式 |

```bash
pip install faster-whisper
note stt install small --backend faster-whisper --language zh-cn
```

语言行为与 whisper-cpp 一致：`zh-cn` → `language=zh` + prompt 简体，`zh-tw` → 繁体 prompt。

---

## vosk 适配器

**文件格式**：`.zip`（安装时自动解压为目录）  
**模型来源**：https://alphacephei.com/vosk/models

| 模型 | 大小 | 语言 | 特点 |
|------|------|------|------|
| vosk-model-small-cn-0.22.zip | 42 MB | 中文 | 最轻量，低配机器首选 |
| vosk-model-cn-0.22.zip | 1.3 GB | 中文 | 高精度中文 |
| vosk-model-small-en-us-0.15.zip | 40 MB | 英文 | 轻量英文 |
| vosk-model-en-us-0.22.zip | 1.8 GB | 英文 | 高精度英文 |

```bash
pip install vosk
note stt install https://alphacephei.com/vosk/models/vosk-model-small-cn-0.22.zip
# 自动检测 backend=vosk，下载后立即解压，删除 zip
```

> Vosk 音频需 16kHz 单声道 WAV，与录音器默认输出格式一致。

---

## paraformer 适配器

**文件格式**：无（funasr 自动管理模型缓存）  
**语言**：中文专用，不需要设置 language 参数

| 模型 ID | 大小 | 特点 |
|---------|------|------|
| `iic/speech_paraformer-large_asr_nat-zh-cn-16k-common-vocab8404-pytorch` | ~900 MB | 非自回归，中文最强，比 Whisper 快 50× |

```bash
pip install funasr   # 与 sensevoice 共用
note stt install iic/speech_paraformer-large_asr_nat-zh-cn-16k-common-vocab8404-pytorch --backend paraformer --language zh-cn
```

---

## macos-speech 适配器

**文件格式**：无（系统 Speech 框架，零安装）  
**平台**：仅 macOS，需要 Xcode Command Line Tools（`swift` 命令）

```bash
xcode-select --install   # 若未安装
note stt install macos-speech --backend macos-speech --language zh-cn
```

支持的 locale：`zh-cn` → `zh-CN`，`zh-tw` → `zh-TW`，`en` → `en-US`，`ja` → `ja-JP`，`ko` → `ko-KR`

> **首次使用**：macOS 会弹出语音识别权限授权窗口，同意后即可正常使用。  
> `requiresOnDeviceRecognition = true` 确保完全本地推理，无网络请求。

---

## 选型建议

| 场景 | 推荐适配器 + 模型 | 原因 |
|------|-----------------|------|
| 中文日常（精度优先） | paraformer | 中文最强，50× 速度 |
| 中文日常（速度优先） | sensevoice / SenseVoiceSmall | 快且准 |
| 多语言混合 | whisper-cpp / large-v3-turbo | 99 种语言，性价比最高 |
| 低配机器离线中文 | vosk / vosk-model-small-cn | 42MB，无 GPU 要求 |
| 纯英文 | whisper-cpp / small.en | 比多语言版更快 |
| 零依赖 macOS | macos-speech | 系统内置，零安装 |
| 无 Python 环境 | whisper-cpp | 纯 C 二进制，无其他依赖 |

---

## 语言代码

| 代码 | 含义 | whisper-cpp | faster-whisper | sensevoice | paraformer | macos-speech |
|------|------|:-----------:|:--------------:|:----------:|:----------:|:------------:|
| `zh-cn` | 简体中文 | `zh` + 简体 prompt | `zh` + 简体 prompt | `zh` | 忽略（中文专用） | `zh-CN` |
| `zh-tw` | 繁体中文 | `zh` + 繁体 prompt | `zh` + 繁体 prompt | `zh` | 忽略 | `zh-TW` |
| `en` | 英文 | `en` | `en` | `en` | 忽略 | `en-US` |
| `auto` | 自动检测 | 不传 `--language` | 不传 `language` | `auto` | 忽略 | `en-US` |
| `ja` / `ko` | 日/韩文 | 直接传 | 直接传 | 直接传 | 忽略 | `ja-JP` / `ko-KR` |
