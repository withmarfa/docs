import { describe, expect, it } from 'vitest';
import capturedState from './fixtures/captured-state.json';
import liveResponse from './fixtures/live-api-response.json';
import { buildApiResponse } from './api';
import { checkedAt } from './fixtures/synthetic';
import { PUBLIC_MONITORS, STALE_AFTER_SECONDS, WRITE_INTERVAL_SECONDS, parseState } from './state';
import type { CompactedState, PageMeta } from './types';

const CAPTURED_STATE = parseState(JSON.stringify(capturedState));
// Marfa Cloud's first check has run: the captured store is from before it was watched.
const STATE: CompactedState = {
  ...CAPTURED_STATE,
  latency: { ...CAPTURED_STATE.latency, cloud: checkedAt(CAPTURED_STATE.lastUpdate) },
};
const NOW = STATE.lastUpdate + 60;

// Four of these monitors are retired but the store still carries them, so the endpoint must leave them out by its own list.
const META: PageMeta = {
  monitors: [
    { id: 'api', name: 'API' },
    { id: 'api-files', name: 'File storage' },
    { id: 'staging', name: 'Staging API' },
    { id: 'staging-files', name: 'Staging file storage' },
    { id: 'docs', name: 'Documentation' },
    { id: 'cloud', name: 'Marfa Cloud' },
  ],
  maintenances: [],
};

describe('the published contract', () => {
  // The published shape is the contract; the captured values are from another moment, so only the keys are compared. `stale` is the one field added.
  it('has the keys of the endpoint it replaces, and `stale`', () => {
    const built = buildApiResponse(STATE, META, NOW);
    expect(Object.keys(built).sort()).toEqual([...Object.keys(liveResponse), 'stale'].sort());
  });

  it('reports only the configured monitors', () => {
    const built = buildApiResponse(STATE, META, NOW);
    expect(Object.keys(built.monitors).sort()).toEqual([...PUBLIC_MONITORS].sort());
  });

  it('gives each monitor the same fields, with the same types, as the endpoint it replaces', () => {
    const built = buildApiResponse(STATE, META, NOW);
    for (const id of PUBLIC_MONITORS) {
      const live = liveResponse.monitors.docs;
      const mine = built.monitors[id];
      expect(Object.keys(mine).sort()).toEqual(Object.keys(live).sort());
      expect(typeof mine.up).toBe('boolean');
      expect(typeof mine.latency).toBe('number');
      expect(typeof mine.location).toBe('string');
      expect(typeof mine.message).toBe('string');
    }
  });

  it('ignores stored state for a monitor that is no longer configured', () => {
    const state: CompactedState = {
      ...STATE,
      incident: {
        ...STATE.incident,
        api: {
          start: [[1_788_000_000], [1_788_650_000]],
          end: [1_788_000_000, null],
          error: [['dummy'], ['Expected codes: 2xx, Got: 530']],
        },
      },
    };
    const built = buildApiResponse(state, META, NOW);
    expect(built.monitors).not.toHaveProperty('api');
    expect(built.monitors).not.toHaveProperty('api-files');
    expect(built.monitors).not.toHaveProperty('staging');
    expect(built.down).toBe(0);
  });

  it('reports a healthy monitor as up with OK', () => {
    const built = buildApiResponse(STATE, META, NOW);
    expect(built.monitors.docs.up).toBe(true);
    expect(built.monitors.docs.message).toBe('OK');
    expect(built.monitors.docs.location).toBe('CDG');
  });

  it('reports an open incident as down, with its latest reason', () => {
    const state: CompactedState = {
      ...STATE,
      incident: {
        ...STATE.incident,
        docs: {
          start: [[1_788_000_000], [1_788_650_000]],
          end: [1_788_000_000, null],
          error: [['dummy'], ['Expected codes: 2xx, Got: 502', 'Timeout']],
        },
      },
    };
    const built = buildApiResponse(state, META, NOW);
    expect(built.monitors.docs.up).toBe(false);
    expect(built.monitors.docs.message).toBe('Timeout');
    expect(built.up).toBe(1);
    expect(built.down).toBe(1);
  });

  // The docs indicator reads a missing monitor as not knowing, where `up: true` would paint it green.
  it('leaves out a monitor with no check yet, rather than reporting it up', () => {
    const { cloud: _cloud, ...latency } = STATE.latency;
    const built = buildApiResponse({ ...STATE, latency }, META, NOW);
    expect(built.monitors).not.toHaveProperty('cloud');
    expect(built.monitors.docs.up).toBe(true);
    expect(built.up).toBe(1);
    expect(built.down).toBe(0);
  });

  it('leaves out a monitor the store has no label for', () => {
    const built = buildApiResponse(STATE, { ...META, monitors: META.monitors.slice(0, 5) }, NOW);
    expect(built.monitors).not.toHaveProperty('cloud');
  });

  it('counts the monitors it reports, not every monitor the checker stored', () => {
    // The checker's own totals span all five stored monitors.
    expect(STATE.overallUp).toBe(5);
    const built = buildApiResponse(STATE, META, NOW);
    expect(built.up).toBe(2);
    expect(built.down).toBe(0);
    expect(built.updatedAt).toBe(STATE.lastUpdate);
  });

  it('says the checks are running when the store was written recently', () => {
    expect(buildApiResponse(STATE, META, STATE.lastUpdate + STALE_AFTER_SECONDS).stale).toBe(false);
  });

  // The docs indicator is green only when `stale` is false: a stamp from a broken clock must not read as a recent check.
  it('says the checks have stopped when the store is stamped well ahead of the clock', () => {
    const ahead = (seconds: number) =>
      buildApiResponse({ ...STATE, lastUpdate: NOW + seconds }, META, NOW).stale;
    expect(ahead(5)).toBe(false);
    expect(ahead(WRITE_INTERVAL_SECONDS)).toBe(false);
    expect(ahead(WRITE_INTERVAL_SECONDS + 1)).toBe(true);
    expect(ahead(30 * 86_400)).toBe(true);
  });

  it('says the checks have stopped once the store is past the window, and still reports what was last known', () => {
    const built = buildApiResponse(STATE, META, STATE.lastUpdate + STALE_AFTER_SECONDS + 1);
    expect(built.stale).toBe(true);
    expect(built.monitors.docs.up).toBe(true);
    expect(built.updatedAt).toBe(STATE.lastUpdate);
  });
});
