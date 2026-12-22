// 先构建网页，再同时跑 e2e/ 下的几个检查。需要环境里已装好 playwright。
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

if (spawnSync('npm', ['run', 'build', '--silent'], { cwd: root, stdio: 'inherit' }).status !== 0) {
  process.exit(1);
}

const codes = await Promise.all(
  ['pages', 'map', 'flow', 'explain', 'books', 'guard', 'sizes', 'offline', 'update', 'preview'].map(
    (name) =>
      new Promise((done) => {
        const child = spawn(process.execPath, [`scripts/e2e/${name}.mjs`], { cwd: root });
        let output = '';
        child.stdout.on('data', (chunk) => (output += chunk));
        child.stderr.on('data', (chunk) => (output += chunk));
        child.on('close', (code) => {
          process.stdout.write(output);
          done(code);
        });
      }),
  ),
);

const failed = codes.filter((code) => code !== 0).length;
console.log(failed ? `${failed} 组检查没有通过` : '全部检查通过');
process.exitCode = failed ? 1 : 0;
