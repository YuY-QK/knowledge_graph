import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { precache } from './precache.config.ts';

const api = process.env['API_URL'] ?? 'http://127.0.0.1:8787';

// 预览版放在 GitHub Pages 的子目录里，用 KG_BASE 指定；正式版在根目录
export default defineConfig({
  base: process.env['KG_BASE'] ?? '/',
  plugins: [preact(), precache()],
  server: { proxy: { '/api': api } },
});
