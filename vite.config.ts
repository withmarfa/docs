import react from '@vitejs/plugin-react';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import mdx from 'fumadocs-mdx/vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import { buildDefines, prerenderFilter } from '@withmarfa/docs-kit/vite';

export default defineConfig({
  define: buildDefines({ commitEnv: 'MARFA_BUILD_COMMIT', posthogKeyEnv: 'DOCS_POSTHOG_KEY' }),
  server: {
    port: 3000,
  },
  plugins: [
    mdx(),
    tailwindcss(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart({
      // Prerender starts at the landing page, `/`, and crawls its links. No
      // page links to the sitemap, so it is listed for prerender to write.
      pages: [{ path: '/' }, { path: '/sitemap.xml' }],
      prerender: {
        enabled: true,
        // /version.json, /mcp and everything under /api/ must stay Worker
        // routes rather than being frozen into the asset store. Prerender
        // crawls links, so a docs page that links to one of them would otherwise
        // turn it into a static asset: /version.json would answer from a cache
        // instead of the route's `no-store`, and the JSON and MCP addresses
        // would answer from a frozen file, ignoring the query.
        filter: prerenderFilter({ files: ['version.json'], trees: ['/api'], paths: ['/mcp'] }),
      },
    }),
    react(),
  ],
  resolve: {
    tsconfigPaths: true,
    // Force a single React instance — fumadocs-openapi's UI otherwise pulls a
    // second copy under the workerd SSR environment, nulling React's dispatcher.
    dedupe: ['react', 'react-dom'],
    alias: {
      tslib: 'tslib/tslib.es6.js',
    },
  },
  ssr: {
    // Bundle the OpenAPI UI into the SSR build so it shares the app's React.
    noExternal: ['fumadocs-openapi'],
  },
});
