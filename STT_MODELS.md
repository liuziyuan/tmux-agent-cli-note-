# STT Models Reference

Compatible models for each speech-to-text backend in this project.

---

## whisper-cpp

**Requires:** `brew install whisper-cpp` (macOS) or build from [source](https://github.com/ggerganov/whisper.cpp)  
**Format:** `.bin` files downloaded from [ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp)  
**Languages:** Multilingual (99 languages) or English-only (`.en` variants)

All models use the base URL: `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-{name}.bin`

| Model | Size | Notes |
|-------|------|-------|
| `tiny` | 75 MB | Fastest, lowest accuracy |
| `tiny-q5_1` | 31 MB | tiny, 5-bit quantized |
| `tiny-q8_0` | 42 MB | tiny, 8-bit quantized |
| `tiny.en` | 75 MB | English-only |
| `base` | 142 MB | Good balance for low-end hardware |
| `base-q5_1` | 57 MB | base, 5-bit quantized |
| `base-q8_0` | 78 MB | base, 8-bit quantized |
| `base.en` | 142 MB | English-only |
| `small` | 466 MB | Recommended default |
| `small-q5_1` | 181 MB | small, 5-bit quantized |
| `small-q8_0` | 252 MB | small, 8-bit quantized |
| `small.en` | 466 MB | English-only |
| `medium` | 1.5 GB | Higher accuracy |
| `medium-q5_0` | 514 MB | medium, 5-bit quantized |
| `medium.en` | 1.5 GB | English-only |
| `large-v1` | 2.9 GB | Legacy large |
| `large-v2` | 2.9 GB | Improved large |
| `large-v3` | 2.9 GB | Best accuracy |
| `large-v3-q5_0` | 1.1 GB | large-v3, 5-bit quantized |
| `large-v3-turbo` | 1.6 GB | Faster large-v3 (recommended for large) |
| `large-v3-turbo-q5_0` | 547 MB | large-v3-turbo, 5-bit quantized |

**Install examples:**
```bash
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin
note stt install https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin
```

---

## faster-whisper

**Requires:** `pip3 install faster-whisper torchaudio torch --index-url https://download.pytorch.org/whl/cpu`  
**Format:** HuggingFace model ID (library downloads to `~/.cache/huggingface/hub/` on first use)  
**Source:** [Systran organization on HuggingFace](https://huggingface.co/Systran)

### Standard models (multilingual)

| Model ID | Languages | Notes |
|----------|-----------|-------|
| `Systran/faster-whisper-tiny` | 99 | Fastest |
| `Systran/faster-whisper-base` | 99 | ~141 MB cached |
| `Systran/faster-whisper-small` | 99 | Good accuracy |
| `Systran/faster-whisper-medium` | 99 | Higher accuracy |
| `Systran/faster-whisper-large-v1` | 99 | Legacy |
| `Systran/faster-whisper-large-v2` | 99 | Improved |
| `Systran/faster-whisper-large-v3` | 99 | Best accuracy |

### Distil models (faster, English-focused)

| Model ID | Notes |
|----------|-------|
| `Systran/faster-distil-whisper-small.en` | English-only, compact |
| `Systran/faster-distil-whisper-medium.en` | English-only |
| `Systran/faster-distil-whisper-large-v2` | Multilingual distilled |
| `Systran/faster-distil-whisper-large-v3` | Multilingual distilled, recommended |

**Install examples:**
```bash
note stt install Systran/faster-whisper-small --backend faster-whisper --language multi
note stt install Systran/faster-distil-whisper-large-v3 --backend faster-whisper --language multi
```

---

## sensevoice

**Requires:** `pip3 install funasr torchaudio torch --index-url https://download.pytorch.org/whl/cpu`  
**Format:** HuggingFace / ModelScope model ID  
**Source:** [iic organization](https://huggingface.co/iic)

| Model ID | Languages | Notes |
|----------|-----------|-------|
| `iic/SenseVoiceSmall` | zh, en, ja, ko, yue | Recommended — multilingual, emotion/event detection |

SenseVoice supports Simplified Chinese, Traditional Chinese, English, Japanese, Korean, and Cantonese. It also detects emotion tags and audio events (laughter, music, etc.) in transcriptions.

**Install:**
```bash
note stt install iic/SenseVoiceSmall --backend sensevoice --language multi
```

---

## paraformer

**Requires:** `pip3 install funasr torchaudio torch --index-url https://download.pytorch.org/whl/cpu`  
**Format:** HuggingFace / ModelScope model ID  
**Source:** [iic organization](https://huggingface.co/iic)

| Model ID | Language | Notes |
|----------|----------|-------|
| `iic/paraformer-zh` | zh | Mandarin, recommended |
| `iic/paraformer-zh-streaming` | zh | Streaming, lower latency |
| `iic/paraformer-en` | en | English |

Paraformer is optimized for Mandarin Chinese with punctuation restoration and inverse text normalization.

**Install examples:**
```bash
note stt install iic/paraformer-zh --backend paraformer --language zh-cn
note stt install iic/paraformer-en --backend paraformer --language en
```

---

## vosk

**Requires:** `pip3 install vosk`  
**Format:** `.zip` file (auto-extracted after download)  
**Source:** [alphacephei.com/vosk/models](https://alphacephei.com/vosk/models)

### English

| Model | Size | Notes |
|-------|------|-------|
| [vosk-model-small-en-us-0.15](https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip) | 40 MB | Lightweight, good for testing |
| [vosk-model-en-us-0.22-lgraph](https://alphacephei.com/vosk/models/vosk-model-en-us-0.22-lgraph.zip) | 128 MB | Dynamic graph model |
| [vosk-model-en-us-0.22](https://alphacephei.com/vosk/models/vosk-model-en-us-0.22.zip) | 1.8 GB | Accurate generic US English |
| [vosk-model-en-us-0.42-gigaspeech](https://alphacephei.com/vosk/models/vosk-model-en-us-0.42-gigaspeech.zip) | 2.3 GB | Best accuracy, podcast/dictation |

### Chinese

| Model | Size | Notes |
|-------|------|-------|
| [vosk-model-small-cn-0.22](https://alphacephei.com/vosk/models/vosk-model-small-cn-0.22.zip) | 42 MB | Lightweight Mandarin |
| [vosk-model-cn-0.22](https://alphacephei.com/vosk/models/vosk-model-cn-0.22.zip) | 1.6 GB | Accurate Mandarin |

### Other languages

| Model | Language | Size |
|-------|----------|------|
| [vosk-model-small-ja-0.22](https://alphacephei.com/vosk/models/vosk-model-small-ja-0.22.zip) | Japanese | 48 MB |
| [vosk-model-small-ko-0.22](https://alphacephei.com/vosk/models/vosk-model-small-ko-0.22.zip) | Korean | 82 MB |
| [vosk-model-small-fr-0.22](https://alphacephei.com/vosk/models/vosk-model-small-fr-0.22.zip) | French | 41 MB |
| [vosk-model-small-de-0.15](https://alphacephei.com/vosk/models/vosk-model-small-de-0.15.zip) | German | 45 MB |
| [vosk-model-small-es-0.42](https://alphacephei.com/vosk/models/vosk-model-small-es-0.42.zip) | Spanish | 39 MB |
| [vosk-model-small-ru-0.22](https://alphacephei.com/vosk/models/vosk-model-small-ru-0.22.zip) | Russian | 45 MB |

**Install examples:**
```bash
note stt install https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip --language en
note stt install https://alphacephei.com/vosk/models/vosk-model-cn-0.22.zip --language zh-cn
note stt install https://alphacephei.com/vosk/models/vosk-model-small-ja-0.22.zip --language ja
```

---

## macos-speech

**Requires:** `swift` — included with Xcode Command Line Tools (`xcode-select --install`)  
**Platform:** macOS only  
**Format:** No model file — uses Apple's on-device `SFSpeechRecognizer`

No download required. Register a language to create an entry in `note stt list`:

| Language code | Locale | Notes |
|---------------|--------|-------|
| `en` | en-US | English |
| `zh-cn` | zh-CN | Simplified Chinese |
| `zh-tw` | zh-TW | Traditional Chinese |
| `ja` | ja-JP | Japanese |
| `ko` | ko-KR | Korean |

**Install examples:**
```bash
note stt install macos-en    --backend macos-speech --language en
note stt install macos-zh-cn --backend macos-speech --language zh-cn
note stt install macos-zh-tw --backend macos-speech --language zh-tw
note stt install macos-ja    --backend macos-speech --language ja
note stt install macos-ko    --backend macos-speech --language ko
```

The name (e.g. `macos-en`) is arbitrary — it becomes the model ID shown in `note stt list`.

---

## Quick comparison

| Backend | Best for | Offline | Size range | Chinese |
|---------|----------|---------|------------|---------|
| whisper-cpp | Speed + GPU (macOS Metal) | Yes | 31MB–2.9GB | Yes |
| faster-whisper | Accuracy + CPU efficiency | Yes | ~140MB–3GB | Yes |
| sensevoice | Chinese/multilingual + emotion | Yes | ~250MB | Excellent |
| paraformer | Mandarin punctuation accuracy | Yes | ~900MB | Excellent |
| vosk | Ultra-lightweight / embedded | Yes | 39MB–2.3GB | Yes |
| macos-speech | Zero setup on macOS | Yes | 0 MB | Yes |
