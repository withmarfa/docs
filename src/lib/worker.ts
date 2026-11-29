import { createWorkerHandler as createKitWorkerHandler, type Assets, type Next, type Stage } from '@withmarfa/docs-kit/server';
import { agentReads, type AgentReadOptions } from '@/lib/agent-reads';
import { rateLimit, type Limiters } from '@/lib/rate-limit';
import { markdownResponse, pageForPath } from '@/lib/source';

export type { Next, Stage };

/**
 * What the docs Worker does to a request before the router sees it. The slash
 * redirect, Markdown negotiation and the static files are the docs-kit's
 * stages (`@withmarfa/docs-kit/server`); this adds the two the docs own, which
 * run ahead of them.
 */
export type WorkerOptions = {
  assets?: Assets;
  app: Next;
  /** Counts agent reads in PostHog, bounded by its own limiter. Left out, nothing is counted. */
  analytics?: AgentReadOptions;
  /** The rate limiting bindings. A limiter left out is not applied. */
  limiters?: Limiters;
};

/**
 * Counting runs outermost, so it sees the final response, and sends nothing for
 * a `429`. The limit runs before everything else, so a refused client costs the
 * Worker nothing more.
 */
export function createWorkerHandler({ assets, app, analytics, limiters = {} }: WorkerOptions): Next {
  const before: Stage[] = [];
  if (analytics?.key) before.push(agentReads(analytics));
  before.push(rateLimit(limiters));
  return createKitWorkerHandler({ assets, app, pages: { pageForPath, markdownResponse }, before });
}
