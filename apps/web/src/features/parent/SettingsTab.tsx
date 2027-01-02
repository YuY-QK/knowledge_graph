import { PACE_DAILY, PACE_DAYS, type Family, type Rules } from '@kg/core';
import { useEffect, useState } from 'preact/hooks';
import { Button, Notice, OptionGroup } from '../../ui/index.ts';
import { savedPhet, savePhet } from '../../usecases/content/labs.ts';
import { storeRule } from '../../usecases/family/parent.ts';
import { sayLines, speechSupported, type Accent } from '../../usecases/speech.ts';
import { retryVoices, voiceState, watchVoiceState, type Sex } from '../../usecases/voices.ts';
import type { Dispatch } from '../app/state.ts';
import { changeSettings, settings } from '../common/settings.ts';
import { useSave } from '../common/useSave.tsx';
import { BackupSection, firstUse } from './Backup.tsx';
import { SyncSection } from './Sync.tsx';

/** 家长 · 设置 */
export function SettingsTab({ family, dispatch }: { family: Family; dispatch: Dispatch }) {
  return (
    <>
      <RulesSection rules={family.rules} />
      <Reading />
      <h3>多设备同步</h3>
      <SyncSection family={family} dispatch={dispatch} />
      <h3>备份</h3>
      <BackupSection since={firstUse(family)} dispatch={dispatch} />
      <h3>其他</h3>
      <div class="stack">
        <Button variant="soft" onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'pin', then: 'change' } })}>
          改家长密码
        </Button>
        <Button variant="soft" onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'erase' } })}>
          清空全部数据
        </Button>
        <a class="small-link" href="#/check">
          设备测试
        </a>
      </div>
    </>
  );
}

function RulesSection({ rules }: { rules: Rules }) {
  const save = useSave();
  const days = PACE_DAYS[rules.pace];
  const group = <K extends keyof Rules>(key: K, label: string, options: { value: Rules[K]; label: string }[]) => (
    <div class="setting">
      <span>{label}</span>
      <OptionGroup
        label={label}
        value={String(rules[key])}
        onChange={(value) => void save.run(() => storeRule(key, options.find((option) => String(option.value) === value)!.value))}
        options={options.map((option) => ({ value: String(option.value), label: option.label }))}
      />
    </div>
  );
  return (
    <>
      <h3>学习规则</h3>
      <div class="settings">
        {group('quizCount', '每次做几道题', [3, 5, 8].map((count) => ({ value: count as Rules['quizCount'], label: `${count} 道` })))}
        {group('pass', '怎样算点亮', [
          { value: 'all', label: '都做对' },
          { value: 'one', label: '最多错 1 道' },
        ])}
        {group('pace', '复习安排', [
          { value: 'fast', label: '多一点' },
          { value: 'std', label: '标准' },
          { value: 'slow', label: '少一点' },
        ])}
      </div>
      <p class="muted">
        每科一天最多复习 {PACE_DAILY[rules.pace]} 颗，轮不到的照样亮着，往后排，不会堆起来。刚点亮的 {days[1]} 天后复习，越记越牢就隔得越久，最长 {days.at(-1)} 天。所有孩子共用。
      </p>
      {save.error}
    </>
  );
}

function Reading() {
  const [autoRead, setAutoRead] = useState(settings().autoRead);
  const [accent, setAccent] = useState<Accent>(settings().accent ?? 'us');
  const [voice, setVoice] = useState<Sex>(settings().voice ?? 'f');
  const [state, setState] = useState(voiceState);
  const save = useSave();
  useEffect(() => {
    void retryVoices();
    return watchVoiceState(() => setState(voiceState()));
  }, []);
  const change = async (value: 'on' | 'off') => {
    if (await save.run(() => changeSettings({ autoRead: value === 'on' }))) setAutoRead(value === 'on');
  };
  const changeAccent = async (value: Accent) => {
    if (await save.run(() => changeSettings({ accent: value }))) setAccent(value);
  };
  const changeVoice = async (value: Sex) => {
    if (await save.run(() => changeSettings({ voice: value }))) setVoice(value);
  };
  return (
    <>
      <h3>这台设备</h3>
      <div class="settings">
        <div class="setting">
          <span>一、二年级自动读题</span>
          <OptionGroup
            label="一、二年级自动读题"
            value={autoRead ? 'on' : 'off'}
            onChange={(value) => void change(value)}
            options={[
              { value: 'on', label: '开' },
              { value: 'off', label: '关' },
            ]}
          />
        </div>
        <div class="setting">
          <span>朗读的声音</span>
          <OptionGroup
            label="朗读的声音"
            value={voice}
            onChange={(value) => void changeVoice(value)}
            options={[
              { value: 'f', label: '女声' },
              { value: 'm', label: '男声' },
            ]}
          />
        </div>
        <div class="setting">
          <span>英语发音</span>
          <OptionGroup
            label="英语发音"
            value={accent}
            onChange={(value) => void changeAccent(value)}
            options={[
              { value: 'us', label: '美音' },
              { value: 'gb', label: '英音' },
            ]}
          />
        </div>
      </div>
      {speechSupported() && (
        <>
          <p class="muted">
            英语和语文自带的内容用这个声音读，别的用设备自己的声音。
            {{ ready: '声音已经存在这台设备上，不连网也能听。', loading: '声音正在下载，下好以前先用设备自己的声音。', failed: '声音没下载完，先用设备自己的声音，连上网会接着下载。' }[state]}
          </p>
          <Button variant="soft" onClick={() => sayLines(['你好，我们一起去看星星吧！', "What's he like? He's clever and hard-working."])}>
            听一听
          </Button>
        </>
      )}
      {!speechSupported() && <Notice>这台设备没有朗读声音，读题按钮不会显示。</Notice>}
      {save.error}
      <PhetSection />
    </>
  );
}

/** 科学的仿真实验不打进应用，第一次打开时下载。这里一次全存好，以后不连网也能打开 */
function PhetSection() {
  const [count, setCount] = useState<{ saved: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    savedPhet().then(setCount, () => {});
  }, []);
  if (!count) return null;
  const all = count.saved === count.total;
  const run = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await savePhet((saved) => setCount({ ...count, saved }));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
      savedPhet().then(setCount, () => {});
    }
  };
  return (
    <div class="stack">
      <p>
        科学的仿真实验：{all ? `${count.total} 个都存好了，不连网也能打开。` : `存了 ${count.saved} 个，一共 ${count.total} 个。没存的第一次打开要连网。`}
      </p>
      {!all && (
        <Button variant="soft" disabled={busy} onClick={() => void run()}>
          {busy ? `正在下载，存好 ${count.saved} 个了……` : '全部存到这台设备（约 50 MB）'}
        </Button>
      )}
      {failed && <Notice tone="bad">没有下载完。连上网再点一次，存好的不会重新下载。</Notice>}
    </div>
  );
}
