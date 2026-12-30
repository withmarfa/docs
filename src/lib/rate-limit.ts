import { rateLimited } from '@/lib/docs-api';
import { mcpRateLimited } from '@/lib/mcp/server';
import { withoutTrailingSlash } from '@withmarfa/docs-kit';
import type { Stage } from '@withmarfa/docs-kit/server';

// Cloudflare's Workers rate limiting binding, keyed by client address; counts are per location and approximate, which suits a flood guard. The MCP tools specification says a server MUST rate limit tool invocations.

export type Limiter = { limit(options: { key: string }): Promise<{ success: boolean }> };

export type Limiters = { mcp?: Limiter; search?: Limiter; siteSearch?: Limiter };

// The window of every binding in seconds, and the `Retry-After` a refused client gets. `cloudflare.config.ts` must say the same; `cloudflare-config.test.ts` checks it.
export const RATE_LIMIT_PERIOD_SECONDS = 60;

// A limiter not bound (local, tests), a request with no client address and a limiter that throws are skipped: a fault in the limit must not take the site down.
export function rateLimit(limiters: Limiters): Stage {
  return async (request, next) => {
    if (request.method === 'OPTIONS') return next(request);

    // The router answers a write to `/mcp/` too, and the slash redirect is for reads alone.
    const pathname = withoutTrailingSlash(new URL(request.url).pathname);
    const mcp = pathname === '/mcp';
    const limiter = mcp
      ? limiters.mcp
      : pathname === '/api/docs/search'
        ? limiters.search
        : pathname === '/api/search'
          ? limiters.siteSearch
          : undefined;
    const client = request.headers.get('CF-Connecting-IP');
    if (!limiter || !client) return next(request);

    let allowed = true;
    try {
      allowed = (await limiter.limit({ key: client })).success;
    } catch {
      // Fail open.
    }
    if (allowed) return next(request);
    return mcp ? mcpRateLimited(RATE_LIMIT_PERIOD_SECONDS) : rateLimited(RATE_LIMIT_PERIOD_SECONDS);
  };
}
