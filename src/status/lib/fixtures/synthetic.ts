import type { CompactedState } from '../types';

export function packLatency(samples: { time: number; ping: number; loc: string }[]) {
  const hex = (bytes: Uint8Array) =>
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  const loc: { v: string[]; c: number[] } = { v: [], c: [] };
  for (const sample of samples) {
    if (loc.v[loc.v.length - 1] !== sample.loc) {
      loc.v.push(sample.loc);
      loc.c.push(1);
    } else {
      loc.c[loc.c.length - 1] += 1;
    }
  }
  return {
    time: samples
      .map((s) => hex(new Uint8Array(new Uint32Array([s.time]).buffer)))
      .join(''),
    ping: samples
      .map((s) => hex(new Uint8Array(new Uint16Array([s.ping]).buffer)))
      .join(''),
    loc,
  };
}

// One sample a few minutes before `lastUpdate`: the smallest store in which a monitor has been checked.
export function checkedAt(lastUpdate: number) {
  return packLatency([{ time: lastUpdate - 180, ping: 40, loc: 'LHR' }]);
}

export function syntheticState(
  lastUpdate: number,
  over: Partial<CompactedState> = {},
): CompactedState {
  return {
    lastUpdate,
    overallUp: 3,
    overallDown: 0,
    incident: {},
    latency: { api: checkedAt(lastUpdate) },
    ...over,
  };
}
