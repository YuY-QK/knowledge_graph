"""用语音识别把声音包听一遍，列出听着不像原句的，再由人判断是读错还是没听清。

python scripts/voices/listen.py <SenseVoice 模型目录> [声音……]
设 PART=1/4 只听四份里的第一份，可以几份同时跑。
模型：sherpa-onnx 的 asr-models 里的 sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17；另外要装 sherpa-onnx
"""
import json, os, re, struct, subprocess, sys
from pathlib import Path

import numpy as np
import sherpa_onnx
from pypinyin import lazy_pinyin

ROOT = Path(__file__).resolve().parents[2]
part, parts = map(int, os.environ.get('PART', '1/1').split('/'))
model, names = Path(sys.argv[1]), sys.argv[2:]
files = {file.name.split('.')[0]: file for file in sorted((ROOT / 'apps/web/public/voices').glob('*.pack'))}
for name in names or files:
    pack = files[name].read_bytes()
    start = 4 + struct.unpack('<I', pack[:4])[0]
    index = json.loads(pack[4:start])
    ear = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=str(model / 'model.int8.onnx'), tokens=str(model / 'tokens.txt'), language='zh' if name.startswith('zh') else 'en', num_threads=1)
    plain = (lambda text: lazy_pinyin(re.sub(r'\W', '', text))) if name.startswith('zh') else (lambda text: re.sub(r'[^a-z]', '', text.lower()))
    odd, seconds = [], 0
    for text, (at, size) in list(index.items())[part - 1::parts]:
        sound = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'mp3', '-i', 'pipe:0', '-ar', '16000', '-ac', '1', '-f', 'f32le', 'pipe:1'], input=pack[start + at:start + at + size], capture_output=True, check=True).stdout
        x = np.frombuffer(sound, np.float32)
        seconds += len(x) / 16000
        stream = ear.create_stream()
        stream.accept_waveform(16000, x)
        ear.decode_stream(stream)
        if plain(stream.result.text) != plain(text): odd.append(f'{text} → {stream.result.text}（{len(x) / 16000:.1f} 秒）')
    print(f'{name} 第 {part}/{parts} 份：{seconds / 60:.1f} 分钟，听着不像的 {len(odd)} 条', *odd, sep='\n  ', flush=True)
