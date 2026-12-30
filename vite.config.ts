import react from '@vitejs/plugin-react';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { fumadocsMdx } from 'fumadocs-mdx/vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import { buildDefines, prerenderFilter } from '@withmarfa/docs-kit/vite';
import { apiReference } from './src/lib/openapi.ts';

export default defineConfig({
  define: buildDefines({ commitEnv: 'MARFA_BUILD_COMMIT', posthogKeyEnv: 'DOCS_POSTHOG_KEY' }),
  server: {
    port: 3000,
  },
  plugins: [
    fumadocsMdx(),
    apiReference(),
    tailwindcss(),
    cloudflare({ types: { generate: false } }),
    tanstackStart({
      // No page links to the sitemap, so prerender is told to write it.
      pages: [{ path: '/' }, { path: '/sitemap.xml' }],
      prerender: {
        enabled: true,
        // Prerender crawls links, so a page linking to /version.json, /mcp or
        // /api/ would freeze it into a static asset that ignores `no-store` and the query.
        filter: prerenderFilter({ files: ['version.json'], trees: ['/api'], paths: ['/mcp'] }),
      },
    }),
    react(),
  ],
  resolve: {
    tsconfigPaths: true,
    alias: {
      tslib: 'tslib/tslib.es6.js',
    },
  },
});
