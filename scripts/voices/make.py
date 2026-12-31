"""把自带内容里要读的话合成好，写成 apps/web/public/voices/ 里的声音包。用法见同一目录的 README.md。

python scripts/voices/make.py <模型目录> [声音……]
合成过的直接沿用。要重做的，写正则：REDO='.' 是全部，REDO='^水果$' 是一条。
"""
import hashlib, io, json, os, re, struct, subprocess, sys, wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import onnxruntime as ort
from scipy.signal import sosfilt

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'apps/web/public/voices'
LIST = ROOT / 'apps/web/src/usecases/voices.json'
RATE = 24000
SPEED = 0.9
# 单独读一个词，模型常常含糊不清：先读一句引子，再把后面的词切出来，语气也用长句的。
# 试过 35 个词，语音识别能听对的从 8 个变成 33 个。英语的单词也这样，30 个里英音男声从 8 个变成 19 个
# 冒号后面要有空格，读完才会停一下，不然和后面的词连在一起切不开
LEAD, SHORT, STYLE = '请跟我读：', 6, 45
LEAD_EN = 'Repeat it.'
# 引子读完在第几秒，换了引子要重新量
GAP, GAP_EN = (1.55, 1.85), {'us-f': (0.95, 1.18), 'us-m': (0.88, 1.09), 'gb-m': (1.0, 1.22)}
# 英音女声读完引子不停顿，切不开；单词改用正常语速，收紧头尾，30 个里能听对的从 4 个变成 16 个
NO_LEAD = 'gb-f'
ZH, EN = 'kokoro-multi-lang-v1_1', 'kokoro-multi-lang-v1_0'
# 用户 2026-12-31 挑的声音：模型、几号、语言
VOICES = {
    'zh-f': (ZH, 9, 'zh'), 'zh-m': (ZH, 63, 'zh'),
    'us-f': (EN, 2, 'us'), 'us-m': (EN, 16, 'us'),
    'gb-f': (EN, 21, 'gb'), 'gb-m': (EN, 26, 'gb'),
}


class Chinese:
    """Kokoro 官方的注音程序，会变调。课本写明的读音和 voice-readings.json 里的优先"""

    def __init__(self, readings, fixes, casual):
        import jieba.posseg as psg
        from misaki import zh, zh_frontend
        from pypinyin import Style, lazy_pinyin
        self.readings, self.fixes, self.pinyin = readings, fixes, lambda text: lazy_pinyin(text, style=Style.TONE)
        self.frontend, self.clean = zh.ZHG2P(version='1.1').frontend, zh.ZHG2P.map_punctuation
        self.module, self.cut = zh_frontend, psg.lcut
        self.pair = type(psg.lcut('好')[0])
        self.forced, self.formal, self.casual = {}, True, casual
        guess, change = self.frontend._get_initials_finals, self.frontend.tone_modifier.modified_tone
        self.frontend._get_initials_finals = lambda word: self.split(self.forced[word]) if word in self.forced else guess(word)

        def modified(word, tag, finals):
            """写明了读音的和诗文，只变调，不自作主张读轻声"""
            before = list(finals)
            after = change(word, tag, finals)
            return [old if new[-1] == '5' else new for old, new in zip(before, after)] if self.formal else after

        self.frontend.tone_modifier.modified_tone = modified

    @staticmethod
    def split(sounds):
        from pypinyin.contrib.tone_convert import to_finals_tone3, to_initials
        initials, finals = [], []
        for sound in sounds:
            start = to_initials(sound)
            end = to_finals_tone3(sound, neutral_tone_with_five=True)
            if re.fullmatch(r'i\d', end):
                end = {'z': 'ii', 'c': 'ii', 's': 'ii', 'zh': 'iii', 'ch': 'iii', 'sh': 'iii', 'r': 'iii'}.get(start, 'i') + end[-1]
            initials.append(start)
            finals.append(end)
        return initials, finals

    def __call__(self, text):
        words, self.forced, self.formal = None, {}, text not in self.casual
        if text in self.fixes:
            words = []
            for part in re.findall(r'[，。；：？！、（）]|[^/，。；：？！、（）()]+(?:\([^)]*\)[^/，。；：？！、（）()]*)*', self.fixes[text]):
                word = re.sub(r'\([^)]*\)', '', part)
                words.append(word)
                if re.match(r'\W', word): continue
                sounds = self.pinyin(word)
                for one in re.finditer(r'\(([^)]*)\)', part):
                    sounds[len(re.sub(r'\([^)]*\)', '', part[:one.start()])) - 1] = one[1]
                self.forced[word] = sounds
        elif isinstance(self.readings.get(text), str):
            self.forced[text] = re.findall(r"[^\s'’]+", self.readings[text])
            words = [text]
        elif text in self.readings:
            one = self.readings[text]
            self.forced[text] = [one['pinyin'] if char == one['char'] else sound for char, sound in zip(text, self.pinyin(text))]
            words = [text]
        if words is not None:
            if ''.join(words) != text or any(len(sounds) != len(word) for word, sounds in self.forced.items()): raise SystemExit(f'读音和字对不上：{text}')
            pieces = [self.pair(self.clean(word), 'x') if re.match(r'\W', word) else self.pair(word, 'n') for word in words]
            self.module.psg.lcut = lambda _: pieces
        try:
            return self.frontend(self.clean(text), with_erhua=False)[0]
        finally:
            self.module.psg.lcut = self.cut


class English:
    def __init__(self, accent, fixes):
        from misaki import en, espeak
        british = accent == 'gb'
        self.say = en.G2P(trf=False, british=british, fallback=espeak.EspeakFallback(british=british))
        self.fixes = {text: one[accent] for text, one in fixes.items()}

    def __call__(self, text):
        return self.say(self.fixes.get(text, text))[0]


class Model:
    def __init__(self, folder):
        self.tokens = {}
        for line in (folder / 'tokens.txt').read_text('utf8').split('\n'):
            if line: self.tokens[line.rsplit(' ', 1)[0]] = int(line.rsplit(' ', 1)[1])
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        self.session = ort.InferenceSession(folder / 'model.onnx', options)
        self.styles = np.fromfile(folder / 'voices.bin', dtype=np.float32).reshape(-1, 510, 1, 256)

    def __call__(self, sounds, voice, style=None, speed=SPEED):
        missing = [one for one in sounds if one not in self.tokens]
        if missing: raise SystemExit(f'模型没有这些音：{missing}（{sounds}）')
        ids = [self.tokens[one] for one in sounds]
        feed = {'tokens': np.array([[0, *ids, 0]], np.int64), 'style': self.styles[voice][(style or len(ids)) - 1], 'speed': np.array([speed], np.float32)}
        return self.session.run(None, feed)[0].squeeze()


def biquad(x, b, a):
    return sosfilt(np.array([[*b, *a]]) / a[0], x)


def soft(x):
    """压低高音，听着柔和：4500 Hz 以上低 5 dB，3000 Hz 附近低 2.5 dB"""
    A, w = 10 ** (-5 / 40), 2 * np.pi * 4500 / RATE
    c, r = np.cos(w), 2 * A ** 0.5 * np.sin(w) / 2 * 2 ** 0.5
    x = biquad(x, [A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)],
               [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r])
    A, w = 10 ** (-2.5 / 40), 2 * np.pi * 3000 / RATE
    c, s = np.cos(w), np.sin(w) / 2 / 0.9
    return biquad(x, [1 + s * A, -2 * c, 1 - s * A], [1 + s / A, -2 * c, 1 - s / A])


def after_lead(x, start, end):
    """引子和词之间最安静的地方切开。切得靠前会带上引子的末一个字，靠后会丢掉“席”“喘”开头的气声"""
    level = np.sqrt(np.convolve(x ** 2, np.ones(240) / 240, 'same'))
    start = int(RATE * start)
    return x[start + int(np.argmin(level[start:int(RATE * end)])):]


def trim(x):
    """头尾收得更紧，不留气声"""
    x = tidy(x)
    level = np.sqrt(np.convolve(x ** 2, np.ones(240) / 240, 'same'))
    loud = np.where(level > level.max() * 0.03)[0]
    x = x[max(0, loud[0] - 720):loud[-1] + 960].copy()
    n = min(720, len(x) // 4)
    x[-n:] *= np.linspace(1, 0, n)
    return x


def tidy(x):
    """去掉头尾的空白，淡入淡出，音量调成一样"""
    energy = np.convolve(x ** 2, np.ones(240) / 240, 'same')
    loud = np.where(energy > energy.max() * 2e-4)[0]
    x = x[max(0, loud[0] - 1200):loud[-1] + 4800].copy()
    n = min(480, len(x) // 4)
    x[:n] *= np.linspace(0, 1, n)
    x[-2 * n:] *= np.linspace(1, 0, 2 * n)
    voiced = x[abs(x) > 0.01]
    x *= 0.09 / np.sqrt((voiced ** 2).mean())
    return x * min(1, 0.9 / abs(x).max())


def mp3(x):
    file = io.BytesIO()
    with wave.open(file, 'wb') as out:
        out.setnchannels(1); out.setsampwidth(2); out.setframerate(RATE)
        out.writeframes((x * 32767).astype('<i2').tobytes())
    command = ['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-b:a', '48k', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'mp3', 'pipe:1']
    return subprocess.run(command, input=file.getvalue(), capture_output=True, check=True).stdout


def clips_of(name):
    for file in OUT.glob(f'{name}.*.pack'):
        pack = file.read_bytes()
        start = 4 + struct.unpack('<I', pack[:4])[0]
        return {text: pack[start + at:start + at + size] for text, (at, size) in json.loads(pack[4:start]).items()}
    return {}


def main():
    redo = re.compile(os.environ['REDO']) if os.environ.get('REDO') else None
    models, names = Path(sys.argv[1]), sys.argv[2:] or list(VOICES)
    texts = json.loads(subprocess.run(['node', ROOT / 'scripts/voice-texts.mjs', '--json'], capture_output=True, check=True).stdout)
    fixes = json.loads((ROOT / 'packages/content/voice-readings.json').read_text('utf8'))
    OUT.mkdir(parents=True, exist_ok=True)
    for name in names:
        folder, voice, lang = VOICES[name]
        model = Model(models / folder)
        sounds = Chinese(texts['readings'], fixes['zh'], texts['casual']) if lang == 'zh' else English(lang, fixes['en'])
        lead = sounds(LEAD if lang == 'zh' else LEAD_EN).strip() + ' '
        old = {text: clip for text, clip in clips_of(name).items() if not (redo and redo.search(text))}

        def make(one):
            text, said = one
            if text in old: return old[text]
            if lang != 'zh':
                if ' ' in text: return mp3(tidy(model(said, voice)))
                if name == NO_LEAD: return mp3(trim(model(said, voice, speed=1.0)))
                return mp3(trim(after_lead(model(f"{lead}{said}{'' if text[-1] in '.?!' else '.'}", voice), *GAP_EN[name])))
            x = after_lead(model(lead + said + ('' if text[-1] in '，。；：？！' else '.'), voice, STYLE), *GAP) if len(text) <= SHORT else model(said, voice)
            return mp3(tidy(soft(tidy(x))))

        # 注音程序不能同时用，先都注好；合成可以几条一起
        said = [(text, sounds(text)) for text in texts['zh' if lang == 'zh' else 'en']]
        with ThreadPoolExecutor(os.cpu_count()) as pool: clips = list(pool.map(make, said))
        index, data = {}, b''
        for (text, _), clip in zip(said, clips):
            index[text] = [len(data), len(clip)]
            data += clip
        # 文件：4 个字节写目录有多长，然后是目录（JSON），然后一条接一条的 MP3
        head = json.dumps(index, ensure_ascii=False, separators=(',', ':')).encode()
        pack = struct.pack('<I', len(head)) + head + data
        file = f'{name}.{hashlib.sha256(pack).hexdigest()[:10]}.pack'
        for before in OUT.glob(f'{name}.*.pack'): before.unlink()
        (OUT / file).write_bytes(pack)
        print(name, len(index), '条', round(len(pack) / 1e6, 1), 'MB', flush=True)
    LIST.write_text(json.dumps({file.name.split('.')[0]: {'file': file.name, 'size': file.stat().st_size} for file in sorted(OUT.glob('*.pack'))}, indent=1) + '\n')


if __name__ == '__main__': main()
