// Kept apart from the route files so a test can call the handlers without a router.

import { listTopics, MAX_SEARCH_LIMIT, searchDocs } from '@/lib/docs-tools';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

// The same `{ error, message }` shape as the other errors; `Retry-After` is in seconds.
export function rateLimited(retryAfterSeconds: number): Response {
  const response = json(
    { error: 'rate_limited', message: `Too many requests. Try again in ${retryAfterSeconds} seconds.` },
    429,
  );
  response.headers.set('Retry-After', String(retryAfterSeconds));
  return response;
}

export async function handleDocsSearch(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;

  const query = params.get('q') ?? '';
  if (!query.trim()) {
    return json({ error: 'invalid_query', message: '`q` is required' }, 400);
  }

  let limit: number | undefined;
  const rawLimit = params.get('limit');
  if (rawLimit !== null) {
    limit = /^\d+$/.test(rawLimit) ? Number(rawLimit) : NaN;
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_SEARCH_LIMIT) {
      return json(
        { error: 'invalid_limit', message: `\`limit\` must be an integer from 1 to ${MAX_SEARCH_LIMIT}` },
        400,
      );
    }
  }

  return json(await searchDocs(query, limit));
}

export function handleDocsTopics(): Response {
  return json(listTopics());
}
