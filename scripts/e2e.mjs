// 先构建网页，再同时跑 e2e/ 下的几个检查。需要环境里已装好 playwright。
import { spawn, spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

if (spawnSync('npm', ['run', 'build', '--silent'], { cwd: root, stdio: 'inherit' }).status !== 0) {
  process.exit(1);
}

const names = ['sizes', 'map', 'home', 'parent', 'content', 'templates', 'flow', 'explain', 'guard', 'offline', 'preview', 'pages', 'books', 'update', 'labs', 'placement', 'prep', 'review', 'science', 'english', 'chinese', 'themes', 'print', 'sync', 'access', 'route', 'voices'];
const run = (name) =>
  new Promise((done) => {
    const child = spawn(process.execPath, ['--experimental-strip-types', '--disable-warning=ExperimentalWarning', `scripts/e2e/${name}.mjs`], { cwd: root });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => {
      process.stdout.write(output);
      done(code);
    });
  });

// 同时跑的组数跟着电脑的核数走，全挤在一起会因为太慢而超时
const codes = [];
await Promise.all(
  Array.from({ length: Math.max(2, availableParallelism()) }, async () => {
    for (let name = names.shift(); name; name = names.shift()) codes.push(await run(name));
  }),
);

const failed = codes.filter((code) => code !== 0).length;
console.log(failed ? `${failed} 组检查没有通过` : '全部检查通过');
process.exitCode = failed ? 1 : 0;
