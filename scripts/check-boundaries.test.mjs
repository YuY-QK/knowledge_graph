import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkFile, checkRepo } from './check-boundaries.mjs';

const core = 'packages/core/src/a.ts';
const templates = 'packages/templates/src/a.ts';
const server = 'packages/server/src/a.ts';
const cloudflare = 'adapters/cloudflare/src/a.ts';
const local = 'adapters/local/src/a.ts';
const web = 'apps/web/src/features/home/a.tsx';

const violations = [
  ['core 引用包', core, "import { x } from 'hono';"],
  ['core 引用别的层', core, "import type { X } from '@kg/server';"],
  ['templates 引用 server', templates, "export * from '@kg/server';"],
  ['server 引用适配器包', server, "import x from '@kg/adapter-local';"],
  ['server 引用 Node 模块', server, "import { readFile } from 'node:fs';"],
  ['不带前缀的 Node 模块', server, "const fs = require('fs');"],
  ['动态引用', core, "const m = await import('preact');"],
  ['类型里的引用', core, "type X = import('hono').Hono;"],
  ['reference 指令', core, '/// <reference types="node" />'],
  ['相对路径越出本包', server, "import '../../../adapters/local/src/server.ts';"],
  ['正式代码引用测试', server, "import '../test/contract.ts';"],
  ['适配器互相引用', local, "import x from '@kg/adapter-cloudflare';"],
  ['web 引用 server', web, "import { createApp } from '@kg/server';"],
  ['web 引用 Node 模块', web, "import 'node:path';"],
  ['content 里放代码', 'packages/content/a.ts', 'export const a = 1;'],
  ['ui 引用 features', 'apps/web/src/ui/a.tsx', "import x from '../features/home/Home.tsx';"],
  ['ui 引用 data', 'apps/web/src/ui/a.ts', "import x from '../data/db.ts';"],
  ['组件直接读数据', web, "import x from '../../data/db.ts';"],
  ['data 引用 usecases', 'apps/web/src/data/a.ts', "import x from '../usecases/quiz.ts';"],
  ['usecases 引用 features', 'apps/web/src/usecases/a.ts', "import x from '../features/home/Home.tsx';"],
  ['别处引用 Cloudflare 包', local, "import { env } from 'cloudflare:workers';"],
  ['测试里也不行', 'packages/server/test/a.test.ts', "import x from '@cloudflare/vitest-pool-workers';"],
  ['Cloudflare 类型', server, 'let x: DurableObjectState;'],
  ['Cloudflare 类型的泛型', web, 'let x: ExportedHandler<unknown>;'],
  ['别处放 wrangler 配置', 'adapters/local/wrangler.toml', 'name = "x"'],
  ['别处依赖 wrangler', 'package.json', '{ "devDependencies": { "wrangler": "4" } }'],
  ['别处加 Cloudflare 类型', 'tsconfig.base.json', '{ "types": ["@cloudflare/workers-types"] }'],
  ['window', core, 'const w = window.innerWidth;'],
  ['document', templates, "document.createElement('div');"],
  ['localStorage', server, "localStorage.getItem('a');"],
  ['indexedDB', core, 'const db = indexedDB;'],
  ['globalThis 上的全局量', core, 'globalThis.document.title;'],
  ['简写属性', core, 'export const o = { window };'],
  ['Node 全局量', server, 'const code = process.env.CODE;'],
  ['Date.now', core, 'const t = Date.now();'],
  ['new Date()', templates, 'const t = new Date();'],
  ['Math.random', templates, 'const r = Math.random;'],
  ['随机编号', server, 'const id = crypto.randomUUID();'],
  ['方括号写法', core, "Math['random']();"],
  ['css 十六进制', 'apps/web/src/ui/ui.css', 'a { color: #fff; }'],
  ['css rgb', 'apps/web/src/a.css', 'a { box-shadow: 0 0 1px rgba(0,0,0,.1); }'],
  ['tsx hsl', web, "const s = { color: 'hsl(0 0% 0%)' };"],
  ['tsx 里的色号', web, 'export const A = () => <svg fill="#FFE45C" />;'],
];

const allowed = [
  ['core 内部引用', 'packages/core/src/sub/a.ts', "import type { X } from '../records.ts';"],
  ['templates 用 core', templates, "import type { StoredRecord } from '@kg/core';"],
  ['server 用 hono', server, "import { Hono } from 'hono';\nimport { cors } from 'hono/cors';"],
  ['server 用传入的时间和 Request', server, 'export const f = (now: number, r: Request) => new Date(now);'],
  ['注释和字符串里的名字', core, "// window Date.now()\nconst s = 'document.cookie, Math.random()';"],
  ['同名的属性和参数', core, 'export const f = (o: { window: number }, document: string) => o.window + document;'],
  ['同名的局部变量', core, 'export function f() { const window = 1; return { a: window }; }'],
  ['测试用 vitest 和 node', 'adapters/local/test/a.test.ts', "import 'vitest';\nimport 'node:os';\nimport '@kg/server/contract';"],
  ['Cloudflare 适配器', cloudflare, "import { DurableObject } from 'cloudflare:workers';\nlet x: DurableObjectState;"],
  ['Cloudflare 配置', 'adapters/cloudflare/wrangler.jsonc', '{}'],
  ['本机适配器', local, "import 'node:sqlite';\nimport { serve } from '@hono/node-server';\nprocess.env;"],
  ['web 的正常引用', web, "import { useState } from 'preact/hooks';\nimport '@kg/core';\nimport '../../ui/index.ts';\nimport '../../usecases/quiz.ts';"],
  ['web 用浏览器功能', web, 'document.title = String(Date.now() + Math.random());'],
  ['构建配置', 'apps/web/vite.config.ts', "import preact from '@preact/preset-vite';\nimport { defineConfig } from 'vite';"],
  ['tokens.css 可以写色号', 'apps/web/src/ui/tokens.css', ':root { --a: #fff; --b: rgba(0,0,0,.5); }'],
  ['用变量和不是色号的 #', 'apps/web/src/ui/ui.css', '/* 原来是 #fff */\n#app { color: var(--ink); }'],
  ['字符实体', web, 'export const A = () => <b>&#215; 第 #1 题</b>;'],
  ['根目录脚本调用工作区', 'package.json', '{ "scripts": { "a": "npm run dev --workspace @kg/adapter-cloudflare" } }'],
];

describe('分层和样式检查', () => {
  it.each(violations)('拦住：%s', (_, path, text) => {
    expect(checkFile(path, text)).not.toEqual([]);
  });

  it.each(allowed)('放行：%s', (_, path, text) => {
    expect(checkFile(path, text)).toEqual([]);
  });

  it('扫描整个仓库时给出文件和行号，跳过依赖目录', () => {
    const root = mkdtempSync(join(tmpdir(), 'kg-check-'));
    const add = (path, text) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    };
    add(core, '\nwindow.alert();');
    add('packages/core/node_modules/x/a.ts', 'window.alert();');
    expect(checkRepo(root)).toEqual([`${core}:2 packages/core 不能用浏览器的 window`]);
    rmSync(root, { recursive: true, force: true });
  });
});
