import { createWorkerHandler as createKitWorkerHandler, type Assets, type Next, type Stage } from '@withmarfa/docs-kit/server';
import { agentReads, type AgentReadOptions } from '@/lib/agent-reads';
import { rateLimit, type Limiters } from '@/lib/rate-limit';
import { markdownResponse, pageForPath } from '@/lib/source';

export type { Next, Stage };

export type WorkerOptions = {
  assets?: Assets;
  app: Next;
  analytics?: AgentReadOptions;
  limiters?: Limiters;
};

// Counting runs outermost, so it sees the final response and sends nothing for a `429`; the limit runs first, so a refused client costs the Worker nothing more.
export function createWorkerHandler({ assets, app, analytics, limiters = {} }: WorkerOptions): Next {
  const before: Stage[] = [];
  if (analytics?.key) before.push(agentReads(analytics));
  before.push(rateLimit(limiters));
  return createKitWorkerHandler({ assets, app, pages: { pageForPath, markdownResponse }, before });
}
