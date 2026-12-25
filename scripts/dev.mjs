// 同时启动本机版接口和网页开发服务器，任一个退出就一起停
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const apiPort = process.env.PORT ?? '8787';
const webPort = process.env.WEB_PORT ?? '5173';
const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');

const run = (args, env) =>
  spawn(process.execPath, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });

const children = [
  run(['--experimental-strip-types', '--watch', 'adapters/local/src/main.ts'], { PORT: apiPort }),
  run([vite, 'apps/web', '--port', webPort, '--strictPort'], { API_URL: `http://127.0.0.1:${apiPort}` }),
];

let stopping = false;
const stop = (code) => {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill();
};
for (const child of children) child.on('exit', (code) => stop(code ?? 1));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
