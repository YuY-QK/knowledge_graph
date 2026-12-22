import { Button, Notice, OptionGroup } from '../../ui/index.ts';
import { speechVerdict, type Results } from '../../usecases/check/results.ts';
import { speak, speechSupported, type Voice } from '../../usecases/check/speech.ts';
import { LOCAL_ONLY } from '../../usecases/check/device.ts';
import { Section } from './Section.tsx';

const SENTENCES = [
  { key: 'first', text: '9 加 5 等于几' },
  { key: 'second', text: '二分之一加三分之一，要先通分' },
] as const;

interface Props {
  results: Results;
  voices: Voice[];
  update: (change: Partial<Results>) => void;
}

export function SpeechSection({ results, voices, update }: Props) {
  return (
    <Section title={`${LOCAL_ONLY ? 3 : 4}. 朗读`} verdict={speechVerdict(results)}>
      <p>先把音量调大。点“朗读”，然后告诉我们听没听到。</p>
      {!speechSupported() && <Notice tone="bad">这个浏览器不支持朗读</Notice>}
      {SENTENCES.map(({ key, text }) => (
        <div class="check-row" key={key}>
          <Button onClick={() => speak(text)} disabled={!speechSupported()}>
            朗读“{text}”
          </Button>
          <OptionGroup
            label={`“${text}”听到了吗`}
            value={results.heard?.[key] === undefined ? '' : results.heard[key] ? 'yes' : 'no'}
            onChange={(value) => update({ heard: { ...results.heard, [key]: value === 'yes' } })}
            options={[
              { value: 'yes', label: '听到了' },
              { value: 'no', label: '没听到' },
            ]}
          />
        </div>
      ))}
      <p>中文声音：{voices.length} 个</p>
      <ul>
        {voices.map((voice) => (
          <li key={`${voice.name} ${voice.lang}`}>
            {voice.name}（{voice.lang}，{voice.local ? '设备自带' : '要联网'}）
          </li>
        ))}
      </ul>
    </Section>
  );
}
