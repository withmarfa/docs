import react from '@vitejs/plugin-react';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import { buildDefines } from '@withmarfa/docs-kit/vite';

// Deliberately absent:
// - `mdx()`: it would invite an import that drags the docs corpus into this bundle.
// - `resolve.tsconfigPaths`: `@/*` points into the docs application, so an aliased
//   import in `src/status` would build the wrong thing; without it the build fails.
// - Prerender: the page reports what is true now, not at build time.
export default defineConfig({
  define: buildDefines({ commitEnv: 'MARFA_BUILD_COMMIT', posthogKeyEnv: 'DOCS_POSTHOG_KEY' }),
  server: {
    // Both dev servers run in one tree.
    port: 3001,
  },
  build: {
    // The docs build owns `dist/`.
    outDir: 'dist-status',
  },
  plugins: [
    tailwindcss(),
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      configPath: './wrangler.status.jsonc',
    }),
    tanstackStart({
      srcDirectory: 'src/status',
      prerender: { enabled: false },
    }),
    react(),
  ],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
});
