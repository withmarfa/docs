// Declared by hand like `src/status/cloudflare-env.d.ts`: the Cloudflare plugin generates fourteen thousand lines for one `fetch`. Each target excludes the other's file, because two declarations of one module do not merge.
declare module 'cloudflare:workers' {
  type RateLimiter = { limit(options: { key: string }): Promise<{ success: boolean }> };

  // Every binding is optional, so the stages also run where none exists, as in tests.
  export const env: {
    ASSETS?: { fetch(request: Request): Promise<Response> };
    DOCS_MCP_LIMITER?: RateLimiter;
    DOCS_SEARCH_LIMITER?: RateLimiter;
    DOCS_SITE_SEARCH_LIMITER?: RateLimiter;
    DOCS_COUNT_LIMITER?: RateLimiter;
  };

  export function waitUntil(promise: Promise<unknown>): void;
}
