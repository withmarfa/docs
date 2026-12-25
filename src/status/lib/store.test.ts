import { describe, expect, it, vi } from 'vitest';

// The checker writes after each statement, as it can between two reads when each key has its own query.
let generation = 0;
let stored = true;
const statements: string[] = [];

function read(): Record<string, string> {
  if (!stored) return {};
  const written = generation++;
  return { state: `state ${written}`, meta: `meta ${written}` };
}

vi.mock('cloudflare:workers', () => ({
  env: {
    UPTIMEFLARE_D1: {
      prepare(sql: string) {
        statements.push(sql);
        return {
          all: async () => ({
            results: Object.entries(read()).map(([key, value]) => ({ key, value })),
          }),
        };
      },
    },
  },
}));

const { readStore } = await import('./store');

describe('reading the store', () => {
  it('reads state and meta in one query, so they come from the same write', async () => {
    const store = await readStore(1_000_000);
    expect(statements).toHaveLength(1);
    expect(store.state?.replace('state ', '')).toBe(store.meta?.replace('meta ', ''));
  });

  it('reads a store with no rows as nothing, not as an error', async () => {
    stored = false;
    expect(await readStore(2_000_000)).toEqual({ state: null, meta: null });
  });
});
