import type { CompactedState, PageMeta } from './types';
import {
  PUBLIC_MONITORS,
  getIncident,
  incidentCount,
  isChecked,
  isSentinel,
  isStale,
  lastLatency,
} from './state';

export const SITE_URL = 'https://status.marfa.so';

export type ApiMonitor = {
  up: boolean;
  latency: number;
  location: string;
  message: string;
};

export type ApiResponse = {
  up: number;
  down: number;
  updatedAt: number;
  // The checker has stopped writing, so every monitor is what the last check found. The docs navbar indicator shows nothing then.
  stale: boolean;
  monitors: Record<string, ApiMonitor>;
  maintenances: unknown[];
};

// Only `PUBLIC_MONITORS`: the store keeps retired monitors, which would show as down for good, and the docs navbar indicator reads this. Counts come from the monitors reported. The shape is the only published contract, so it is not improved on.
// A monitor with no check yet is left out: `up` has no value for it, and the indicator reads a missing one as not knowing.
export function buildApiResponse(
  state: CompactedState,
  meta: PageMeta | null,
  now: number,
): ApiResponse {
  const monitors: Record<string, ApiMonitor> = {};

  for (const monitor of meta?.monitors ?? []) {
    if (!isPublicMonitor(monitor.id) || !isChecked(state, monitor.id)) continue;

    const last = getIncident(state, monitor.id, incidentCount(state, monitor.id) - 1);
    const open = last !== null && !isSentinel(last) && last.end === null;
    const latency = lastLatency(state, monitor.id);

    monitors[monitor.id] = {
      up: !open,
      // A monitor with no samples reads zero ("not measured"), keeping the field a number.
      latency: latency?.ping ?? 0,
      location: latency?.loc ?? '',
      message: open && last ? last.error[last.error.length - 1] : 'OK',
    };
  }

  const reported = Object.values(monitors);

  return {
    up: reported.filter((monitor) => monitor.up).length,
    down: reported.filter((monitor) => !monitor.up).length,
    updatedAt: state.lastUpdate,
    stale: isStale(state.lastUpdate, now),
    monitors,
    maintenances: meta?.maintenances ?? [],
  };
}

function isPublicMonitor(id: string): boolean {
  return (PUBLIC_MONITORS as readonly string[]).includes(id);
}

export const API_HEADERS = {
  'content-type': 'application/json',
  // The docs navbar indicator reads this cross-origin.
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'Content-Type',
  'cache-control': 'public, max-age=30',
};
