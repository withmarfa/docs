import { env } from 'cloudflare:workers';

// The only module that touches the binding: the test config loads no Cloudflare plugin, so anything importing it would fail at collection.

export type RawStore = {
  state: string | null;
  meta: string | null;
};

// A short cache: a public page bots hit, each uncached view reading the whole blob, and well under the checker's write cooldown.
const CACHE_TTL_MS = 30_000;

let cached: { at: number; value: RawStore } | null = null;

export async function readStore(now = Date.now()): Promise<RawStore> {
  if (cached && now - cached.at < CACHE_TTL_MS) return cached.value;

  // One query, so a write by the checker cannot land between the two reads: fresh state with an old set of gaps and labels paints unwatched days green.
  const { results } = await env.UPTIMEFLARE_D1.prepare(
    "SELECT key, value FROM uptimeflare WHERE key IN ('state', 'meta')",
  ).all<{ key: string; value: string }>();
  const values = new Map(results.map((row) => [row.key, row.value]));
  const value: RawStore = { state: values.get('state') ?? null, meta: values.get('meta') ?? null };
  cached = { at: now, value };
  return value;
}
