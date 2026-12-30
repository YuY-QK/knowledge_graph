import { explainProblem, lastReview, pointsToFix, type PointCheck, type ExplainWay, type Family, type Graph, type Kid } from '@kg/core';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Icon, Notice, OptionGroup, RichText, Sheet } from '../../ui/index.ts';
import { keepDraft, loadDraft, submitExplain } from '../../usecases/family/explain.ts';
import { speak, speechSupported, stopSpeaking } from '../../usecases/speech.ts';
import type { Dispatch } from '../app/state.ts';
import { useSync } from '../common/useSync.ts';
import { useSave } from '../common/useSave.tsx';
import { autoRead } from '../quiz/start.ts';
import { Keywords, Sample } from './Hints.tsx';
import { explainAloud, explainIdeas, explainPrompt } from './start.ts';
import './explain.css';

const MAX_TEXT = 2000;

interface Props {
  kid: Kid;
  family: Family;
  graph: Graph;
  node: string;
  /** 交了以后关掉 */
  onFinish: () => void;
  dispatch: Dispatch;
}

/** 讲一讲：当面讲给家长听，或者写下来，交给家长评价 */
export function Explain({ kid, family, graph, node: id, onFinish, dispatch }: Props) {
  const node = graph.byId.get(id)!;
  const young = kid.grade <= 2;
  const [way, setWay] = useState<ExplainWay>(young ? 'talk' : 'text');
  const [text, setText] = useState('');
  /** 接着上次没写完的 */
  const [restored, setRestored] = useState(false);
  const typed = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [step, setStep] = useState<'telling' | 'leaving' | 'sent'>('telling');
  const save = useSave();
  // 打开时定下来：交了以后数据会变
  const [missed] = useState((): PointCheck[] => {
    const last = lastReview(family, kid.id, id)?.review;
    return last ? pointsToFix(last) : [];
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => stopSpeaking, []);
  useEffect(() => heading.current?.focus(), [step]);
  useEffect(() => {
    void loadDraft(kid.id, id).catch(() => '').then((draft) => {
      if (draft === '' || typed.current) return;
      setWay('text');
      setText(draft);
      setRestored(true);
    });
  }, []);

  /** 边写边存，应用被关掉也能接着写。没存成不打断：字还在页面上，交的时候会说 */
  const write = (next: string) => {
    typed.current = true;
    setText(next);
    keepDraft(kid.id, id, next).catch(() => {});
  };

  const close = () => dispatch({ type: 'closeOverlay' });
  const written = way === 'text' && text.trim() !== '';
  const requestClose = () => {
    if (save.busy) return;
    if (step === 'telling' && written) return setStep('leaving');
    if (step === 'sent') return onFinish();
    close();
  };

  const submit = async () => {
    const found = explainProblem(way, text);
    setProblem(found);
    if (found) return area.current?.focus();
    stopSpeaking();
    const done = `讲好了，${way === 'talk' ? '去请家长来听吧' : '请家长来看吧'}。`;
    if (await save.run(() => submitExplain({ kid: kid.id, node: id, way, text }))) {
      keepDraft(kid.id, id, '').catch(() => {});
      setStep('sent');
      if (autoRead(kid)) speak(done);
    }
  };

  /** 说了会留着，就要真的存好了才关 */
  const leaveForNow = async () => {
    if (await save.run(() => keepDraft(kid.id, id, text))) close();
  };

  const sync = useSync();
  const sent = (
    <div class="explain-end">
      <h3 tabIndex={-1} ref={heading}>
        {way === 'talk' ? '去请家长来听吧！' : '写好了，请家长来看吧！'}
      </h3>
      <p>
        {way === 'talk' ? '讲给家长听，' : ''}讲明白了，「{node.title}」就会亮起来。
      </p>
      <div class="explain-buttons">
        <Button variant="star" onClick={() => dispatch({ type: 'openOverlay', overlay: { type: 'pin', then: 'parent' } })}>
          <Icon name="lock" />
          家长来了
        </Button>
        <Button variant="soft" onClick={onFinish}>
          等一会儿
        </Button>
      </div>
      <p class="hint">
        等一会儿也没关系：家长点上面的“家长”，{way === 'talk' ? '就能开始听' : '就能看到'}。
        {sync.on && (sync.problem ? '现在没连上网，先存在这台设备上，联网后家长在别的设备上也能看到。' : '在别的设备上也能看到。')}
      </p>
      <Sample node={node} label={way === 'talk' ? '讲完了，看看参考讲解' : '看看参考讲解'} points />
    </div>
  );

  const leaving = (
    <div class="explain-end">
      <h3 tabIndex={-1} ref={heading}>
        写的还没交，要关掉吗？
      </h3>
      <p>先关掉也行，写的字会留着，下次接着写。</p>
      {save.error}
      <div class="explain-buttons">
        <Button onClick={() => setStep('telling')}>接着写</Button>
        <Button variant="soft" disabled={save.busy} onClick={() => void leaveForNow()}>
          先关掉
        </Button>
        <Button
          variant="text"
          onClick={() => {
            keepDraft(kid.id, id, '').catch(() => {});
            close();
          }}
        >
          不要了
        </Button>
      </div>
    </div>
  );

  const telling = (
    <div class="explain">
      <h3 tabIndex={-1} ref={heading}>
        {explainPrompt(kid, node)}
      </h3>
      {young && speechSupported() && (
        <Button variant="soft" onClick={() => speak(explainAloud(kid, node))}>
          <Icon name="sound" />
          听一听
        </Button>
      )}
      <ul class="ideas" aria-label="可以说说">
        {explainIdeas(node).map((idea) => (
          <li key={idea}>{idea}</li>
        ))}
      </ul>
      <Keywords node={node} />
      {missed.length > 0 && (
        <Notice title={missed.some(({ wrong }) => wrong) ? '上次这几点还没讲对，这次再想想' : '上次这几点还没讲到，这次加上吧'}>
          <ul class="missed">
            {missed.map((point) => (
              <li key={point.text}>
                <RichText text={point.text} />
                {point.wrong && <b>（上次讲错了）</b>}
              </li>
            ))}
          </ul>
        </Notice>
      )}
      <OptionGroup
        label="怎么讲"
        value={way}
        onChange={setWay}
        options={[
          { value: 'talk', label: '当面讲给家长听' },
          { value: 'text', label: '写下来' },
        ]}
      />
      {way === 'text' && restored && <Notice>上次没写完的还在，可以接着写。</Notice>}
      {way === 'text' && (
        <Field label="打字、粘贴，或者请家长帮你打。点键盘上的麦克风，说的话能变成字" {...(problem && { error: problem })}>
          {(control) => (
            <textarea
              {...control}
              ref={area}
              rows={6}
              maxLength={MAX_TEXT}
              value={text}
              onInput={(event) => {
                write(event.currentTarget.value);
                setProblem(null);
              }}
            />
          )}
        </Field>
      )}
      <div class="sheet-foot">
        {save.error}
        <Button variant="star" wide disabled={save.busy} onClick={() => void submit()}>
          {way === 'talk' ? '准备好了，请家长来听' : '讲完了，交给家长'}
        </Button>
      </div>
    </div>
  );

  return (
    <Sheet title={`讲一讲 · ${node.title}`} closeOnBackdrop={false} onClose={requestClose}>
      {step === 'sent' ? sent : step === 'leaving' ? leaving : telling}
    </Sheet>
  );
}
