import { Button, Notice } from '../../ui/index.ts';
import { acceptUpdate } from '../../usecases/shell/updates.ts';
import { useShell } from '../shell/useShell.ts';
import './home.css';

export function Home() {
  const { updateAvailable } = useShell();
  return (
    <main class="home">
      <h1>知识星图</h1>
      <p>正在搭建</p>
      {updateAvailable && (
        <Notice title="有新版本">
          <Button onClick={acceptUpdate}>现在更新</Button>
        </Notice>
      )}
      <Button variant="star" onClick={() => (location.hash = '#/check')}>
        设备测试
      </Button>
    </main>
  );
}
