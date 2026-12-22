import { useEffect, useRef, useState } from 'preact/hooks';
import { Button, Field, Notice } from '../../ui/index.ts';
import { copyText, isStandalone, LOCAL_ONLY, requestPersist } from '../../usecases/check/device.ts';
import { listNotes, startCheck, type Note } from '../../usecases/check/notes.ts';
import { buildReport, daysSince, formatDate } from '../../usecases/check/report.ts';
import { loadResults, pingVerdict, saveResults, serverVerdict, type Results, type Timed } from '../../usecases/check/results.ts';
import { loadCode, ping, reason, runServerTest, saveCode } from '../../usecases/check/server.ts';
import { watchVoices, type Voice } from '../../usecases/check/speech.ts';
import { acceptUpdate } from '../../usecases/shell/updates.ts';
import { useShell } from '../shell/useShell.ts';
import { OfflineSection } from './OfflineSection.tsx';
import { Section } from './Section.tsx';
import { SpeechSection } from './SpeechSection.tsx';
import './check.css';

export function CheckPage() {
  const shell = useShell();
  const [results, setResults] = useState<Results>({});
  const latest = useRef(results);
  const [notes, setNotes] = useState<Note[]>([]);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [firstOpened, setFirstOpened] = useState<number>();
  const [persisted, setPersisted] = useState<boolean>();
  const [hasCode, setHasCode] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [codeVersion, setCodeVersion] = useState(0);
  const [busy, setBusy] = useState<'ping' | 'server' | null>(null);
  const [report, setReport] = useState<{ text: string; copied: boolean }>();
  const [broken, setBroken] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const reload = () => listNotes().then(setNotes, () => setBroken(true));

  const update = (change: Partial<Results>) => {
    latest.current = { ...latest.current, ...change };
    setResults(latest.current);
    saveResults(latest.current).catch(() => setBroken(true));
  };

  useEffect(() => {
    void (async () => {
      setFirstOpened(await startCheck());
      latest.current = await loadResults();
      setResults(latest.current);
      setHasCode((await loadCode()) !== '');
      await reload();
      setLoaded(true);
    })().catch(() => setBroken(true));
    void requestPersist().then(setPersisted);
    return watchVoices(setVoices);
  }, []);

  const connect = async () => {
    setBusy('ping');
    update({ ping: await ping() });
    setBusy(null);
  };

  const submitCode = async () => {
    if (!codeInput.trim()) return setCodeError('先填测试码');
    try {
      await saveCode(codeInput);
    } catch (error) {
      return setCodeError(reason(error));
    }
    setCodeError('');
    setCodeInput('');
    setHasCode(true);
    setCodeVersion((n) => n + 1);
    await connect();
  };

  const testServer = async () => {
    setBusy('server');
    delete latest.current.bulk;
    delete latest.current.hash;
    update({});
    update({ hash: await runServerTest('hash') });
    update({ bulk: await runServerTest('bulk') });
    setBusy(null);
  };

  const copy = () => {
    const text = buildReport({ results, notes, voices, shellReady: shell.ready, persisted, firstOpened });
    void copyText(text).then((copied) => setReport({ text, copied }));
  };

  const standalone = isStandalone();
  const describe = (result: Timed | undefined) => {
    if (!result) return busy === 'server' ? '正在测…' : '还没测';
    if (result.error) return `失败：${result.error}`;
    const server = result.serverMs === undefined ? '' : `，服务器报 ${result.serverMs} 毫秒`;
    const count = result.count === undefined ? '' : `，核对到 ${result.count} 条`;
    return `${result.ok ? '成功' : '失败'}，用了 ${result.clientMs} 毫秒${server}${count}`;
  };

  return (
    <main class="check-page">
      <a class="btn text" href="#/">
        返回首页
      </a>
      <h1>设备测试</h1>
      <p>从上往下一项一项做，最后点“复制结果”发回来。</p>
      {shell.updateAvailable && (
        <Notice title="有新版本">
          <Button onClick={acceptUpdate}>现在更新</Button>
        </Notice>
      )}
      {broken && (
        <Notice tone="bad" title="这台设备存不了数据">
          请确认没有用“无痕浏览”，然后关掉重新打开。
        </Notice>
      )}

      <Section title="1. 打开方式" verdict={!standalone ? 'fail' : shell.ready ? 'pass' : 'untested'}>
        <p>从主屏幕图标打开：{standalone ? '是' : '不是'}</p>
        {!standalone && (
          <Notice title="请先加到主屏幕">
            用 Safari 打开这个网址，点“分享”按钮（方框加向上的箭头），选“添加到主屏幕”，点“添加”。然后回到主屏幕，从“知识星图”图标打开，点“设备测试”。{!LOCAL_ONLY && '测试码要在那里重新输入一次。'}
          </Notice>
        )}
        <p>
          离线外壳：{shell.ready ? '已就绪' : '还没就绪（联网时打开，等几秒；一直这样就关掉重开）'}
        </p>
        <p>长期保存：{persisted === undefined ? '正在问系统' : persisted ? '批准了' : '没批准（由系统决定，不影响这次测试）'}</p>
        <p>
          第一次打开：
          {firstOpened ? `${formatDate(firstOpened)}，已经过了 ${daysSince(firstOpened)} 天` : '正在读取'}
        </p>
      </Section>

      {!LOCAL_ONLY && (<Section title="2. 测试码" verdict={pingVerdict(results)}>
        <Field label={hasCode ? '已经存好了。要换一个就在这里填' : '测试码'} {...(codeError && { error: codeError })}>
          {(control) => (
            <input
              {...control}
              type="text"
              autocomplete="off"
              autocapitalize="off"
              autocorrect="off"
              spellcheck={false}
              value={codeInput}
              onInput={(event) => setCodeInput(event.currentTarget.value)}
            />
          )}
        </Field>
        <div class="check-row">
          <Button onClick={() => void submitCode()} disabled={busy !== null || !loaded}>
            保存并连接
          </Button>
          {hasCode && (
            <Button variant="soft" onClick={() => void connect()} disabled={busy !== null}>
              再连一次
            </Button>
          )}
        </div>
        <p role="status">
          {busy === 'ping'
            ? '正在连…'
            : results.ping?.ok
              ? `能连上，5 次往返中位 ${results.ping.medianMs} 毫秒`
              : (results.ping?.error ?? '还没连过')}
        </p>
      </Section>)}

      <OfflineSection notes={notes} reload={reload} codeVersion={codeVersion} />

      <SpeechSection results={results} voices={voices} update={update} />

      {!LOCAL_ONLY && (<Section title="5. 服务器测试" verdict={serverVerdict(results)}>
        <p>要联网，先存好测试码。大约几秒钟。</p>
        <Button onClick={() => void testServer()} disabled={busy !== null || !hasCode}>
          开始测试
        </Button>
        <p>密码计算：{describe(results.hash)}</p>
        <p>写 1000 条再读回：{describe(results.bulk)}</p>
      </Section>)}

      <section>
        <h2>{LOCAL_ONLY ? 4 : 6}. 发回结果</h2>
        <Field label="iPadOS 版本（在 设置 → 通用 → 关于本机 里看）">
          {(control) => (
            <input
              {...control}
              type="text"
              value={results.osVersion ?? ''}
              onInput={(event) => update({ osVersion: event.currentTarget.value })}
            />
          )}
        </Field>
        <Button wide onClick={copy} disabled={!loaded}>
          复制结果
        </Button>
        {report?.copied && <Notice tone="good">已经复制，去聊天里粘贴发出来就行。</Notice>}
        {report && !report.copied && (
          <Field label="没能自动复制。长按下面的文字，全选后拷贝">
            {(control) => <textarea {...control} readOnly rows={12} value={report.text} />}
          </Field>
        )}
      </section>
    </main>
  );
}
