import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { CheckPage } from './features/check/CheckPage.tsx';
import { App } from './features/app/App.tsx';
import { registerShell } from './usecases/shell/updates.ts';
import './ui/tokens.css';
import './ui/ui.css';

const root = document.getElementById('app')!;

/** 用 # 后面的部分区分页面：放在任何子目录、没有服务器配合都能打开 */
function Routes() {
  const [route, setRoute] = useState(location.hash);
  useEffect(() => {
    const change = () => {
      setRoute(location.hash);
      scrollTo(0, 0);
    };
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);
  // 设备测试页是临时的，正式版里删掉
  return route === '#/check' ? <CheckPage /> : <App />;
}

// 样式展示页只在开发模式有；正式构建时这一支连同代码一起去掉
if (import.meta.env.DEV && location.pathname === '/styleguide') {
  void import('./features/styleguide/Styleguide.tsx').then(({ Styleguide }) => render(<Styleguide />, root));
} else {
  render(<Routes />, root);
}

registerShell();
