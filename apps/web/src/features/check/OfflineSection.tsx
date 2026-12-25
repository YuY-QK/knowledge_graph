import { useEffect, useState } from 'preact/hooks';
import { Button, Notice, Tag } from '../../ui/index.ts';
import { LOCAL_ONLY } from '../../usecases/check/device.ts';
import { addNote, offlineSteps, offlineVerdict, onSyncTimes, syncNow, type Note } from '../../usecases/check/notes.ts';
import { reason } from '../../usecases/check/server.ts';
import { Section } from './Section.tsx';

interface Props {
  notes: Note[];
  /** 本地库有变化时重新读 */
  reload: () => Promise<void>;
  /** 测试码变了要马上传一次 */
  codeVersion: number;
}

export function OfflineSection({ notes, reload, codeVersion }: Props) {
  const [message, setMessage] = useState('');
  const [saveError, setSaveError] = useState('');

  const sync = () => {
    if (LOCAL_ONLY) return reload();
    return syncNow()
      .then(() => setMessage(''))
      .catch((error: unknown) => setMessage(reason(error)))
      .finally(reload);
  };

  useEffect(() => {
    void sync();
    return onSyncTimes(() => void sync());
  }, [codeVersion]);

  const [written, setWritten] = useState(0);
  useEffect(() => {
    if (!written) return;
    const timer = setTimeout(() => void sync(), 2000);
    return () => clearTimeout(timer);
  }, [written]);

  const add = () => {
    addNote()
      .then(async () => {
        setSaveError('');
        await reload();
        setWritten((n) => n + 1);
      })
      .catch(() => setSaveError('没有存成功，这一条没记下来'));
  };

  const steps = offlineSteps(notes);
  const mark = (done: boolean) => (done ? '✓ 做到了' : '○ 还没有');

  return (
    <Section title={`${LOCAL_ONLY ? 2 : 3}. 离线保存`} verdict={offlineVerdict(notes)}>
      <p>照这个顺序做{!LOCAL_ONLY && '（先在上面存好测试码）'}：</p>
      <ol>
        <li>打开 iPad 的飞行模式（Wi-Fi 也要关掉）</li>
        <li>点三次“记一条”</li>
        <li>把应用完全关掉：从屏幕底部上滑停住，再把它往上划掉</li>
        <li>从主屏幕重新打开，点“设备测试”，三条应该还在</li>
        {LOCAL_ONLY ? (
          <li>关掉飞行模式</li>
        ) : (
          <>
            <li>关掉飞行模式，三条会变成“已上传”</li>
            <li>用电脑打开同一个网址，进“设备测试”，输入测试码，能看到这三条</li>
          </>
        )}
      </ol>
      <p>如果重新打开后记录不见了，或者打不开，就是没通过，请直接告诉我们。</p>
      <div class="check-row">
        <Button onClick={add}>记一条</Button>
        {!LOCAL_ONLY && (
          <Button variant="soft" onClick={() => void sync()}>
            现在同步
          </Button>
        )}
      </div>
      {saveError && <Notice tone="bad">{saveError}</Notice>}
      {message && <Notice>{message}</Notice>}
      <ul class="check-steps">
        <li>没网时记下了：{mark(steps.written)}</li>
        <li>重新打开后还在：{mark(steps.reread)}</li>
        {!LOCAL_ONLY && <li>之后传上去了：{mark(steps.uploaded)}</li>}
      </ul>
      <ul class="check-notes" aria-label="记录">
        {notes.map((note) => (
          <li key={note.id}>
            <span>
              {note.text}
              {note.local ? '' : '（别的设备）'}
            </span>
            {!LOCAL_ONLY && <Tag tone={note.uploaded ? 'quiz' : 'explain'}>{note.uploaded ? '已上传' : '只在本机'}</Tag>}
          </li>
        ))}
      </ul>
    </Section>
  );
}
