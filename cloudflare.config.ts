import { bindings, defineConfig, defineWorker, triggers } from 'cf/config';

const shared = {
  compatibilityDate: '2026-12-17',
  observability: { enabled: true },
};

// Each limiter has its own namespace: two bindings with one share a count.
// The counts are per Cloudflare location and keyed on IP address, which a service
// calling for many people shares. `/mcp` carries every tool call as a request.
const limiter = (namespace: string, limit: number) => bindings.rateLimit({ namespace, simple: { limit, period: 60 } });

export const docs = defineWorker({
  ...shared,
  name: 'marfa-docs',
  entrypoint: 'src/server.ts',
  // The Worker runs first so it can read `Accept` on a prerendered page and serve
  // its Markdown copy; the icons skip it because it has nothing to add.
  // Prerender writes `<path>/index.html`, which would answer at `<path>/` and 307
  // every slash-less link; `drop-trailing-slash` answers at `<path>`.
  assets: {
    htmlHandling: 'drop-trailing-slash',
    runWorkerFirst: ['/*', '!/assets/*', '!/favicon.*', '!/apple-touch-icon.png'],
  },
  env: {
    ASSETS: bindings.assets(),
    DOCS_MCP_LIMITER: limiter('5701', 120),
    DOCS_SEARCH_LIMITER: limiter('5702', 60),
    DOCS_COUNT_LIMITER: limiter('5703', 600),
    DOCS_SITE_SEARCH_LIMITER: limiter('5704', 300),
  },
  domains: ['docs.marfa.so'],
});

export const status = defineWorker({
  ...shared,
  name: 'marfa-status',
  entrypoint: '@tanstack/react-start/server-entry',
  // A route, not a custom domain: the hostname already has a proxied CNAME, and a
  // custom domain cannot be created over it. Deleting this entry and redeploying
  // leaves the route in place: remove it in the dashboard too.
  triggers: [triggers.fetch({ pattern: 'status.marfa.so/*', zone: 'marfa.so' })],
  // Kept on: the publish workflow proves its deploy through this address before the
  // route exists, and the page must stay reachable when the zone it reports on is down.
  workersDev: true,
  env: {
    // The store the checker writes; this Worker only reads it. The id is real, not a
    // placeholder: it is useless without the account's credentials.
    UPTIMEFLARE_D1: bindings.d1({ name: 'uptimeflare_d1', id: 'faedb28a-cc84-4cbc-baf5-adc7d31cf23a' }),
  },
});

export default defineConfig(({ mode }) => ({ worker: mode === 'status' ? status : docs }));
