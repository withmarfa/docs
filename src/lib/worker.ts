import { createWorkerHandler as createKitWorkerHandler, searchWarmup, type Assets, type Next, type Stage } from '@withmarfa/docs-kit/server';
import { ADDRESS_REDIRECTS, addressRedirects, type AddressRedirects } from '@/lib/address-redirects';
import { warm } from '@/lib/docs-tools';
import { agentReads, type AgentReadOptions } from '@/lib/agent-reads';
import { rateLimit, type Limiters } from '@/lib/rate-limit';
import { markdownResponse, pageForPath } from '@/lib/source';

export type { Next, Stage };

export type WorkerOptions = {
  assets?: Assets;
  app: Next;
  analytics?: AgentReadOptions;
  limiters?: Limiters;
  redirects?: AddressRedirects;
  waitUntil?: (promise: Promise<unknown>) => void;
};

// Counting runs outermost, so it sees the final response and sends nothing for a `429`; the limit runs first, so a refused client costs the Worker nothing more. The redirect runs before the kit's stages, so no static file answers for a printed address.
export function createWorkerHandler({ assets, app, analytics, limiters = {}, redirects = ADDRESS_REDIRECTS, waitUntil }: WorkerOptions): Next {
  const before: Stage[] = [];
  if (analytics?.key) before.push(agentReads(analytics));
  before.push(rateLimit(limiters));
  before.push(addressRedirects(redirects));
  if (waitUntil) before.push(searchWarmup({ paths: ['/mcp', '/api/docs/search', '/api/search'], start: warm, waitUntil }));
  return createKitWorkerHandler({ assets, app, pages: { pageForPath, markdownResponse }, before });
}
