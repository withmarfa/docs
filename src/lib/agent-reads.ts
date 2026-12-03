import { POSTHOG_API_HOST } from '@withmarfa/docs-kit';
import type { Stage } from '@withmarfa/docs-kit/server';
import { DOCS_TOOL_NAMES } from '@/lib/mcp/tools';
import type { Limiter } from '@/lib/rate-limit';
import { findPage, markdownPathToSlugs, pageForPath } from '@/lib/source';

// Counts agent requests, which run no page script. Docs Worker only: the status Worker has no `@/` alias.

export const AGENT_READ_EVENT = 'agent_read';

export const CAPTURE_URL = `${POSTHOG_API_HOST}/i/v0/e/`;

export type Surface =
  | 'markdown'
  | 'llms_txt'
  | 'llms_full_txt'
  | 'docs_map'
  | 'mcp'
  | 'search'
  | 'topics'
  | 'api_other';

export type ClientClass =
  | 'claude-code'
  | 'claude'
  | 'codex'
  | 'chatgpt'
  | 'marfa-cli'
  | 'browser'
  | 'script'
  | 'other';

export type McpMethod = 'initialize' | 'tools/list' | 'tools/call' | 'other';

const MCP_METHODS: readonly string[] = ['initialize', 'tools/list', 'tools/call'];

// Matched in order, so the specific clients win over the generic ones.
const CLIENT_PATTERNS: [ClientClass, RegExp][] = [
  ['marfa-cli', /^marfa\//i],
  ['claude-code', /claude[-_ ]?(code|cli)/i],
  ['claude', /claude|anthropic/i],
  ['codex', /codex/i],
  ['chatgpt', /chatgpt|gptbot|oai-searchbot|openai/i],
  ['browser', /^mozilla\//i],
  ['script', /^(curl|wget|httpie|python|node|undici|axios|go-http-client|libwww|okhttp|java)\b|python-requests|aiohttp|httpx/i],
];

export function clientClass(description: string | null | undefined): ClientClass {
  if (!description) return 'other';
  for (const [name, pattern] of CLIENT_PATTERNS) {
    if (pattern.test(description)) return name;
  }
  return 'other';
}

type Read = {
  surface: Surface;
  path?: string;
  via?: 'path' | 'accept';
};

export function describeRead(request: Request): Read | null {
  if (request.method === 'OPTIONS') return null;
  const { pathname } = new URL(request.url);

  switch (pathname) {
    case '/mcp':
      return { surface: 'mcp', path: '/mcp' };
    case '/api/docs/search':
      return { surface: 'search', path: pathname };
    case '/api/docs/topics':
      return { surface: 'topics', path: pathname };
    case '/llms.txt':
      return { surface: 'llms_txt', path: pathname };
    case '/llms-full.txt':
      return { surface: 'llms_full_txt', path: pathname };
    case '/docs-map.md':
      return { surface: 'docs_map', path: pathname };
  }

  if (pathname.startsWith('/api/docs/')) return { surface: 'api_other' };

  if (pathname.endsWith('.md')) {
    // The `.md` route's lookup: a path counts exactly when the route finds a page.
    const page = findPage(markdownPathToSlugs(pathname.replace(/^\//, '').split('/')));
    return { surface: 'markdown', via: 'path', ...(page ? { path: page.url } : {}) };
  }

  return null;
}

// A page address that answered Markdown because the client asked, which keeps `Accept` read only in the kit's `markdownNegotiation` stage.
function describeNegotiated(request: Request, response: Response): Read | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (!(response.headers.get('Content-Type') ?? '').toLowerCase().startsWith('text/markdown')) return null;
  const page = pageForPath(new URL(request.url).pathname);
  return page ? { surface: 'markdown', via: 'accept', path: page.url } : null;
}

type McpFacts = { method: McpMethod; tool?: string; client?: ClientClass };

const MAX_BODY_BYTES = 64 * 1024;

async function readBounded(body: ReadableStream<Uint8Array> | null): Promise<string | null> {
  if (!body) return null;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// A batch is `other`: the current revisions do not send one.
export function mcpFacts(text: string | null): McpFacts {
  let message: unknown;
  try {
    message = text === null ? undefined : JSON.parse(text);
  } catch {
    return { method: 'other' };
  }
  if (!isRecord(message) || typeof message.method !== 'string') return { method: 'other' };

  const method: McpMethod = MCP_METHODS.includes(message.method) ? (message.method as McpMethod) : 'other';
  const params = isRecord(message.params) ? message.params : {};
  const facts: McpFacts = { method };

  if (method === 'tools/call') {
    const tool = (DOCS_TOOL_NAMES as readonly unknown[]).includes(params.name) ? (params.name as string) : 'other';
    facts.tool = tool;
  }

  // `initialize` carries the client in `clientInfo`; the current revision carries it in `_meta` on every request.
  const meta = isRecord(params._meta) ? params._meta['io.modelcontextprotocol/clientInfo'] : undefined;
  const info = isRecord(params.clientInfo) ? params.clientInfo : isRecord(meta) ? meta : undefined;
  if (info && typeof info.name === 'string') facts.client = clientClass(info.name);

  return facts;
}

export function hitsIn(text: string, mcp: boolean): number | undefined {
  try {
    let value: unknown;
    if (mcp) {
      const data = text.split('\n').find((line) => line.startsWith('data:'));
      value = JSON.parse(data ? data.slice(5) : text);
      if (!isRecord(value) || !isRecord(value.result)) return undefined;
      value = value.result.structuredContent;
    } else {
      value = JSON.parse(text);
    }
    return isRecord(value) && Array.isArray(value.hits) ? value.hits.length : undefined;
  } catch {
    return undefined;
  }
}

export type AgentReadEvent = {
  api_key: string;
  event: typeof AGENT_READ_EVENT;
  distinct_id: string;
  properties: Record<string, string | number | boolean>;
};

const METHODS = ['GET', 'HEAD', 'POST', 'DELETE'];

export function buildEvent(key: string, fields: {
  read: Read;
  method: string;
  status: number;
  client: ClientClass;
  mcp?: McpFacts;
  hits?: number;
}): AgentReadEvent {
  const { read, mcp } = fields;
  return {
    api_key: key,
    event: AGENT_READ_EVENT,
    // A fresh random id per event: PostHog advises against a fixed one for anonymous events, and this joins no two events.
    distinct_id: crypto.randomUUID(),
    properties: {
      $process_person_profile: false,
      $geoip_disable: true,
      site: 'docs',
      surface: read.surface,
      method: METHODS.includes(fields.method) ? fields.method : 'other',
      status: fields.status,
      client: fields.client,
      ...(read.path !== undefined && { path: read.path }),
      ...(read.via !== undefined && { via: read.via }),
      ...(mcp && { mcp_method: mcp.method }),
      ...(mcp?.tool !== undefined && { mcp_tool: mcp.tool }),
      ...(fields.hits !== undefined && { hits: fields.hits }),
    },
  };
}

export type AgentReadOptions = {
  key: string;
  waitUntil: (promise: Promise<unknown>) => void;
  fetch?: typeof fetch;
  // Left out, as in tests and local runs, nothing is bounded.
  limiter?: Limiter;
};

const SEND_TIMEOUT_MS = 5000;

// Drops a response copy nobody will read: a cancelled branch settles only when the other is read to its end, so waiting on it can hold the Worker open.
function discard(copy: Response | undefined): void {
  copy?.body?.cancel().catch(() => {});
}

// With a limiter bound, an address it cannot name or a limiter that fails sends nothing: the limit is a ceiling.
async function mayCount(limiter: Limiter | undefined, address: string | null): Promise<boolean> {
  if (!limiter) return true;
  if (!address) return false;
  try {
    return (await limiter.limit({ key: address })).success;
  } catch {
    return false;
  }
}

// Sits outside the other stages so it sees the final response, but sends nothing for a `429`. Nothing in it can fail the request: the limit check and the send run after the response is returned, and a failed send is dropped.
export function agentReads({ key, waitUntil, fetch: send = fetch, limiter }: AgentReadOptions): Stage {
  return async (request, next) => {
    if (!key) return next(request);

    let read: Read | null = null;
    let body: Promise<string | null> | undefined;
    try {
      read = describeRead(request);
      if (read?.surface === 'mcp' && request.method === 'POST') {
        body = readBounded(request.clone().body).catch(() => null);
      }
    } catch {
      read = null;
    }

    const response = await next(request);

    if (response.status === 429) return response;

    try {
      read ??= describeNegotiated(request, response);
      if (!read) return response;
      const counted = read;
      const answer =
        response.status === 200 && (counted.surface === 'search' || counted.surface === 'mcp')
          ? response.clone()
          : undefined;
      const userAgent = clientClass(request.headers.get('User-Agent'));
      const address = request.headers.get('CF-Connecting-IP');

      waitUntil(
        (async () => {
          try {
            if (!(await mayCount(limiter, address))) {
              discard(answer);
              return;
            }
            const mcp = counted.surface === 'mcp' && request.method === 'POST' ? mcpFacts((await body) ?? null) : undefined;
            const wantsHits = counted.surface === 'search' || mcp?.tool === DOCS_TOOL_NAMES[0];
            // A copy nobody reads can make the runtime buffer the whole body.
            if (answer && !wantsHits) discard(answer);
            const hits = answer && wantsHits ? hitsIn(await answer.text(), counted.surface === 'mcp') : undefined;
            const client = mcp?.client && mcp.client !== 'other' ? mcp.client : userAgent;

            const event = buildEvent(key, { read: counted, method: request.method, status: response.status, client, mcp, hits });
            const sent = await send(CAPTURE_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(event),
              signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
            });
            await sent.body?.cancel();
          } catch {
            // A count that cannot be sent is lost. It must never reach the response.
          }
        })(),
      );
    } catch {
      // Nor may anything above it.
    }
    return response;
  };
}
