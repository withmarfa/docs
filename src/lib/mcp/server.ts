// Docs MCP over HTTP at `/mcp`, on the official SDK. Serves the 2026-07-28 revision (per-request metadata, no handshake) and, statelessly, the handshake era (2025-11-25 and earlier), which clients still open with `initialize`.
// `legacy: 'stateless'` is the SDK default (`@modelcontextprotocol/server` 2.4.0), named so that a fresh server per request stays visible: a Worker holds no session across requests.

import { createMcpHandler } from '@modelcontextprotocol/server';
import { createDocsServer } from './tools';

// Permissive CORS on purpose: the specification's `Origin` validation guards privileged local servers against DNS rebinding, and this one is public, unauthenticated and read-only, with browser clients.
const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': [
    'Content-Type',
    'Authorization',
    'MCP-Protocol-Version',
    'Mcp-Session-Id',
    'Mcp-Method',
    'Mcp-Name',
  ].join(', '),
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, Retry-After',
  'Access-Control-Max-Age': '86400',
};

const handler = createMcpHandler(() => createDocsServer(), { legacy: 'stateless' });

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

// The answer to a client over its limit, given by the rate limit stage before the handler runs; the JSON-RPC error has no id, as the SDK answers other refusals.
export function mcpRateLimited(retryAfterSeconds: number): Response {
  return withCors(
    new Response(
      JSON.stringify({
        jsonrpc: '2.0',
        error: { code: -32000, message: `Too many requests. Try again in ${retryAfterSeconds} seconds.` },
        id: null,
      }),
      { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': String(retryAfterSeconds) } },
    ),
  );
}

export async function handleMcpRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  return withCors(await handler.fetch(request));
}
