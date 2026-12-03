import { env } from 'cloudflare:workers';

// The only module that touches the binding: the test config loads no Cloudflare plugin, so anything importing it would fail at collection.

export type RawStore = {
  state: string | null;
  meta: string | null;
};

// A short cache: a public page bots hit, each uncached view reading the whole blob, and well under the checker's write cooldown.
const CACHE_TTL_MS = 30_000;

let cached: { at: number; value: RawStore } | null = null;

async function readKey(key: string): Promise<string | null> {
  const row = await env.UPTIMEFLARE_D1.prepare(
    'SELECT value FROM uptimeflare WHERE key = ?',
  )
    .bind(key)
    .first<{ value: string }>();
  return row?.value ?? null;
}

export async function readStore(now = Date.now()): Promise<RawStore> {
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.value;

  // Both keys or neither: fresh state with a stale set of labels shows the right numbers against the wrong names.
  const [state, meta] = await Promise.all([readKey('state'), readKey('meta')]);
  const value: RawStore = { state, meta };
  cached = { at: now, value };
  return value;
}
