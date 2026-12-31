# 合成朗读的声音

自带的英语、语文内容用合成好的声音读，放在 `apps/web/public/voices/`，一种声音一个文件。加了单词、句子、字词或诗文以后要重新合成；没合成的会用设备自己的声音读，`npm run check:content` 会说有几条。

声音是用户 2026-12-31 挑的，写在 `make.py` 的 `VOICES` 里，换之前先问用户。中文另外压低了高音，听着柔和。

## 准备

- `ffmpeg`、Node、Python 3.13，另外找一个目录放模型和 Python 环境，不放进仓库。
- 模型从 `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/` 下载 `kokoro-multi-lang-v1_0.tar.bz2`（英语）和 `kokoro-multi-lang-v1_1.tar.bz2`（中文），解压到同一个目录。
- 英语断句的 `en_core_web_sm-3.8.0-py3-none-any.whl` 从 `https://github.com/explosion/spacy-models/releases` 下载。

```bash
python3 -m venv venv
venv/bin/pip install -r scripts/voices/requirements.txt
venv/bin/pip install --no-deps --ignore-requires-python misaki==0.9.4 en_core_web_sm-3.8.0-py3-none-any.whl
```

## 合成

```bash
venv/bin/python -W ignore scripts/voices/make.py 模型目录
```

只做一种时在后面写它的名字，如 `zh-f`。合成过的直接沿用，只做新加的；改了读音的要重做，前面写 `REDO='^改了的那句$'`，全部重做写 `REDO=.`（四核电脑上一种声音要十几分钟）。

做完用语音识别听一遍：`venv/bin/python scripts/voices/listen.py 识别模型目录`（多装一个 `sherpa-onnx`）。孤立的单词识别常有误报，挑可疑的给人听。文件名带内容的指纹，设备看到新名字才重新下载；`apps/web/src/usecases/voices.json` 由脚本写。

## 读错了怎么改

- 语文的字和词，照 `packages/content/chinese/nodes.json` 里写的拼音读，不对就改那里。
- 诗文里的多音字和断词，写在 `packages/content/voice-readings.json` 的 `zh`：`/` 隔开词，括号里是前一个字的读音，如 `临行/密密/缝(féng)，`。加诗文时要逐句核对，程序常把“重抖擞”“夜泊”这类读错。
- 英语的多音词写在 `en`，美音、英音各一份，如 `[read](/ɹˈid/)`。

合成的是 Kokoro 模型（hexgrad，Apache 2.0），注音用 misaki（Apache 2.0）。
