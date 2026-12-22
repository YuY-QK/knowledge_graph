// 进入星图之前的几种画面：正在打开、读不了数据、还没有孩子
import type { ComponentChildren } from 'preact';
import { Button, Notice } from '../../ui/index.ts';

function Start({ children }: { children: ComponentChildren }) {
  return (
    <main class="start">
      <h1>知识星图</h1>
      {children}
    </main>
  );
}

const DeviceTestLink = () => (
  <a class="small-link" href="#/check">
    设备测试
  </a>
);

export const Loading = () => (
  <Start>
    <p>正在打开…</p>
  </Start>
);

export const Failed = () => (
  <Start>
    <Notice tone="bad" title="这台设备读不了数据">
      请确认没有用“无痕浏览”，从主屏幕图标重新打开。还是不行的话，清理一下设备空间再试。
    </Notice>
    <Button variant="star" onClick={() => location.reload()}>
      重新打开
    </Button>
    <DeviceTestLink />
  </Start>
);

export const Welcome = ({ banner }: { banner: ComponentChildren }) => (
  <Start>
    <p>先添加一个孩子，就能看到他的星图了。</p>
    {banner}
    {/* 下一批在这里放“添加孩子”按钮：dispatch({ type: 'openOverlay', overlay: { type: 'kidProfile' } })，弹层做好前不显示 */}
    <DeviceTestLink />
  </Start>
);
