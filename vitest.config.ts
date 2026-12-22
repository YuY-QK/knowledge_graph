import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          include: ['{packages,apps}/*/{src,test}/**/*.test.ts', 'adapters/local/test/**/*.test.ts', 'scripts/**/*.test.mjs'],
        },
      },
      './adapters/cloudflare/vitest.config.ts',
    ],
  },
});
