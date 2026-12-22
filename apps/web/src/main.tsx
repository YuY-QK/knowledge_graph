import { render } from 'preact';
import { CheckPage } from './features/check/CheckPage.tsx';
import { Home } from './features/home/Home.tsx';
import { registerShell } from './usecases/shell/updates.ts';
import './ui/tokens.css';
import './ui/ui.css';

const root = document.getElementById('app')!;

// 样式展示页只在开发模式有；正式构建时这一支连同代码一起去掉
if (import.meta.env.DEV && location.pathname === '/styleguide') {
  void import('./features/styleguide/Styleguide.tsx').then(({ Styleguide }) => render(<Styleguide />, root));
} else {
  // 设备测试页是临时的，正式版里删掉
  render(location.pathname === '/check' ? <CheckPage /> : <Home />, root);
}

registerShell();
