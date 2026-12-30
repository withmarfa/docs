import { describe, expect, it } from 'vitest';
import config, { docs, status } from '../../cloudflare.config';
import { RATE_LIMIT_PERIOD_SECONDS } from './rate-limit';

const limiters = Object.entries(docs.env).flatMap(([name, binding]) => (binding.type === 'rate-limit' ? [{ name, ...binding }] : []));

// The tests in worker.test.ts stand in for the platform, so only this file
// notices when the config stops sending page requests to the Worker first.
describe('cloudflare.config.ts', () => {
  // `cf deploy` takes the Worker from the mode, so a swapped mode would publish one site over the other.
  it('gives the status page to its own mode, and the docs site to every other', () => {
    const workerFor = (mode?: string) => config({ mode, isPreview: false }).worker;
    expect(workerFor('status')).toBe(status);
    for (const mode of ['production', 'development', undefined]) expect(workerFor(mode)).toBe(docs);
  });

  it('deploys the custom Worker entry', () => {
    expect(docs.entrypoint).toBe('src/server.ts');
  });

  it('runs the Worker ahead of the static files for page addresses', () => {
    expect(docs.env.ASSETS.type).toBe('assets');
    expect(docs.assets.runWorkerFirst[0]).toBe('/*');
  });

  // Prerender writes `<path>/index.html`. Any other setting answers a page at
  // `<path>/` and redirects every internal link, which has no slash.
  it('answers each page at its address without a trailing slash', () => {
    expect(docs.assets.htmlHandling).toBe('drop-trailing-slash');
  });

  // `src/server.ts` reads these names from `env`. A renamed binding would
  // leave the limiter unbound, and an unbound limiter is skipped without a sound.
  it('binds the four limiters the Worker reads', () => {
    expect(limiters.map(({ name }) => name).sort()).toEqual([
      'DOCS_COUNT_LIMITER',
      'DOCS_MCP_LIMITER',
      'DOCS_SEARCH_LIMITER',
      'DOCS_SITE_SEARCH_LIMITER',
    ]);
  });

  // The two that guard a cost sit below the two that must not stop a person or
  // bound the count of honest reads.
  it('sets the site search box and the count above the limits that guard the search', () => {
    const limit = (name: string) => limiters.find((entry) => entry.name === name)?.simple.limit ?? 0;
    expect(limit('DOCS_SITE_SEARCH_LIMITER')).toBeGreaterThan(limit('DOCS_SEARCH_LIMITER'));
    expect(limit('DOCS_COUNT_LIMITER')).toBeGreaterThan(limit('DOCS_MCP_LIMITER'));
  });

  it('gives each limiter its own namespace, so their counts stay apart', () => {
    const ids = limiters.map(({ namespace }) => namespace);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[1-9]\d*$/);
  });

  it('counts in the window that Retry-After reports, which Cloudflare allows as 10 or 60 seconds', () => {
    for (const limiter of limiters) {
      expect(limiter.simple.period).toBe(RATE_LIMIT_PERIOD_SECONDS);
      expect([10, 60]).toContain(limiter.simple.period);
    }
  });
});
