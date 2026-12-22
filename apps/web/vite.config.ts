import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { precache } from './precache.config.ts';

const api = process.env['API_URL'] ?? 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [preact(), precache()],
  server: { proxy: { '/api': api } },
});
