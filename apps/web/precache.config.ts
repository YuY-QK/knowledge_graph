// 构建插件：列出构建产物，算出版本号，写出 sw.js
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

export function precache(): Plugin {
  let root = '';
  let outDir = '';
  let base = '/';
  return {
    name: 'kg-precache',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      base = config.base;
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      const template = readFileSync(join(root, 'sw.js'), 'utf8');
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(outDir, join(entry.parentPath, entry.name)).split(sep).join('/'))
        .filter((file) => file !== 'sw.js')
        // 声音包大，也很少变：由应用自己下载、单独存，更新应用时不重新下载（src/data/voices.ts）
        .filter((file) => !file.startsWith('voices/'))
        .sort();
      // KG_BUILD_ID 只给页面检查用：内容不变也能构建出一个新版本
      const hash = createHash('sha256').update(template).update(process.env['KG_BUILD_ID'] ?? '');
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)));
      // 首页按目录缓存：有的托管会把 /index.html 重定向，重定向过的响应不能用于页面跳转
      const urls = files.map((file) => (file === 'index.html' ? base : base + file));
      writeFileSync(
        join(outDir, 'sw.js'),
        template
          .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 16)))
          .replace("'__BASE__'", JSON.stringify(base))
          .replace('__FILES__', JSON.stringify(urls)),
      );
    },
  };
}
