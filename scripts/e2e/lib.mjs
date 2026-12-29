// 几个页面检查脚本共用的部分
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

// 没有这个，下载的中文文件名读不出来
process.env.LC_ALL ??= 'C.UTF-8';
export const { chromium } = createRequire(import.meta.url)('playwright');
export const root = fileURLToPath(new URL('../..', import.meta.url));

export function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** 启动一个服务，等到地址能访问。stop 只停自己启动的这一组进程 */
export async function startServer(command, args, env, url) {
  const child = spawn(command, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let log = '';
  child.stdout.on('data', (chunk) => (log += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));
  const exited = new Promise((done) => child.once('exit', done));
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode) return;
    process.kill(-child.pid, 'SIGTERM');
    await exited;
  };
  for (let i = 0; i < 100 && child.exitCode === null; i++) {
    try {
      if ((await fetch(url)).ok) return { stop };
    } catch {
      // 还没起来
    }
    await new Promise((done) => setTimeout(done, 200));
  }
  await stop();
  throw new Error(`服务没有启动：\n${log}`);
}

/** 在页面里找横向滚动、过小的点击区域、没有名字的按钮和挨在一起的按钮 */
export function inspect() {
  const found = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) found.push(`页面横向滚动（${root.scrollWidth} > ${root.clientWidth}）`);
  const dialog = document.querySelector('dialog[open]');
  if (dialog && dialog.scrollWidth > dialog.clientWidth) found.push('弹层横向滚动');

  const scope = dialog ?? document;
  for (const element of scope.querySelectorAll('a[href], button, input, select, textarea, summary, [role="button"], [role="tab"]')) {
    // 勾选框和单选框点整行标签都行，量标签
    const target = element.matches('[type="checkbox"], [type="radio"]') ? (element.closest('label') ?? element) : element;
    // 星图可以缩放，里面的星星按 1 倍缩放时的大小算
    const box = element.closest('[data-map-view]') ? element.getBBox() : target.getBoundingClientRect();
    if (!box.width || !box.height || getComputedStyle(target).visibility === 'hidden') continue;
    const name = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
    const what = `${element.tagName.toLowerCase()} “${name || element.getAttribute('type') || ''}”`;
    // 容许不到 1 像素的取整误差
    if (box.width < 43.5 || box.height < 43.5) found.push(`可点区域小于 44：${what} ${Math.round(box.width)}x${Math.round(box.height)}`);
    if (element.matches('button, [role="button"], [role="tab"]') && !name && !element.getAttribute('title')) {
      found.push(`按钮没有名字：${element.outerHTML.slice(0, 80)}`);
    }
  }

  // 看得见的边之间至少留 8：小按钮四周有 4 的透明边，要先减掉。粘在底部的那一条盖在内容上面，只和自己里面的比
  const buttons = [...scope.querySelectorAll('.btn')].flatMap((element) => {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (!box.width || !box.height || !element.checkVisibility({ visibilityProperty: true })) return [];
    const clear = style.borderTopColor === 'rgba(0, 0, 0, 0)' ? parseFloat(style.borderTopWidth) : 0;
    return [{
      name: element.textContent.trim(), bar: element.closest('.sheet-bar, .sheet-foot, .actions.main'),
      left: box.left + clear, right: box.right - clear, top: box.top + clear, bottom: box.bottom - clear,
    }];
  });
  buttons.forEach((one, i) => {
    for (const other of buttons.slice(i + 1)) {
      if (one.bar !== other.bar) continue;
      const across = Math.max(one.left, other.left) - Math.min(one.right, other.right);
      const down = Math.max(one.top, other.top) - Math.min(one.bottom, other.bottom);
      const gap = Math.max(across, down);
      if (gap < 7.5) found.push(`两个按钮挨得太近：“${one.name}”和“${other.name}”只隔 ${Math.round(gap)}`);
    }
  });
  return found;
}

/** 收集问题，最后输出文字结论 */
export async function report(name, run) {
  const problems = [];
  try {
    await run((problem) => problems.push(problem));
  } catch (error) {
    // 带上是脚本哪一行停下的
    const line = /e2e\/(?!lib|app-lib)[\w-]+\.mjs:\d+/.exec(error.stack ?? '')?.[0];
    problems.push(`${error.message}${line ? `（${line}）` : ''}`);
  }
  for (const problem of problems) console.error(problem);
  console.log(problems.length ? `${name}发现 ${problems.length} 个问题` : `${name}通过`);
  process.exitCode = problems.length ? 1 : 0;
}
