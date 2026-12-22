import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

const api = process.env['API_URL'] ?? 'http://127.0.0.1:8787';

export default defineConfig({
  plugins: [preact()],
  server: { proxy: { '/api': api } },
});
