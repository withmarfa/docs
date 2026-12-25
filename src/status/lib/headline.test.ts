import { describe, expect, it } from 'vitest';
import { checkedAt, syntheticState } from './fixtures/synthetic';
import { statusHeadline } from './headline';
import { STALE_AFTER_SECONDS, buildView } from './state';
import type { PageMeta } from './types';

const NOW = 1_788_652_000;
const META: PageMeta = {
  since: NOW - 30 * 86_400,
  monitors: [
    { id: 'docs', name: 'Documentation' },
    { id: 'cloud', name: 'Marfa Cloud' },
  ],
  maintenances: [],
};

function headline(latency: string[], opts: { down?: string; age?: number } = {}) {
  const state = syntheticState(NOW - (opts.age ?? 0), {
    latency: Object.fromEntries(latency.map((id) => [id, checkedAt(NOW - (opts.age ?? 0))])),
    incident: opts.down
      ? { [opts.down]: { start: [[NOW - 600]], end: [null], error: [['Timeout']] } }
      : {},
  });
  return statusHeadline(buildView(state, META, ['docs', 'cloud'], NOW));
}

describe('what the page says first', () => {
  it('says all is operational only when every system has been checked and is up', () => {
    expect(headline(['docs', 'cloud'])).toEqual({ tone: 'up', title: 'All systems operational' });
  });

  it('counts the systems that are down', () => {
    expect(headline(['docs', 'cloud'], { down: 'cloud' })).toEqual({
      tone: 'down',
      title: '1 of 2 systems down',
    });
  });

  it('names a system that has not been checked, and does not call the rest all operational', () => {
    expect(headline(['docs'])).toEqual({
      tone: 'pending',
      title: 'Marfa Cloud has not been checked yet',
    });
  });

  it('names every system that has not been checked', () => {
    expect(headline([]).title).toBe('Documentation and Marfa Cloud have not been checked yet');
  });

  it('says the checks have stopped before anything else, whatever was last found', () => {
    const stale = STALE_AFTER_SECONDS + 1;
    expect(headline(['docs', 'cloud'], { age: stale })).toEqual({
      tone: 'stopped',
      title: 'Checks have stopped',
    });
    expect(headline(['docs', 'cloud'], { age: stale, down: 'cloud' }).tone).toBe('stopped');
  });
});
