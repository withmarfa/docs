import { defineConfig } from 'vitest/config';
import mdx from 'fumadocs-mdx/vite';
import { fileURLToPath } from 'node:url';
import { apiReference } from './src/lib/openapi.ts';

// The app's Cloudflare, TanStack Start and React plugins are deliberately absent:
// loading them would drag a browser runtime into request-and-response tests.
export default defineConfig({
  plugins: [mdx(), apiReference()],
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    testTimeout: 30000,
    // Vitest's module cache keys on a module's own text, not on `source.config.ts` or
    // `src/generated/changelog.json`, so a cached page would keep stale releases.
    fsModuleCache: false,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      collections: fileURLToPath(new URL('./.source', import.meta.url)),
    },
  },
});
