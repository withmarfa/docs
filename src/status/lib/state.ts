import type { CompactedState, IncidentRecord, LatencyRecord, PageMeta } from './types';
import { resolveLocation } from './colo';

// The binding lives in `store.ts`, so this module is tested without a Workers runtime.

// The monitors this page renders and its JSON endpoint reports; the store keeps labels for retired ones.
// Defined outside this target because the docs navbar indicator reads the same list.
export { PUBLIC_MONITORS } from '../../lib/shared';

// Retention in the checker, and so the widest window we can report.
export const HISTORY_WINDOW_SECONDS = 90 * 24 * 60 * 60;

// The checker re-seeds a zero-length placeholder incident at the retention window's far edge on every tick. Not an outage.
const SENTINEL_ERROR = 'dummy';

const nativeFromHex = (Uint8Array as unknown as { fromHex?: (hex: string) => Uint8Array })
  .fromHex;

// A runtime check, not a suppression: `Uint8Array.fromHex` is in workerd (1.20261129) but not in the ES2022 library this build compiles against (TypeScript 7.0.2, @types/node 26.6.11), and a suppression becomes an unused-directive error once the types gain it.
function hexToBytes(hex: string): Uint8Array {
  if (nativeFromHex) return nativeFromHex(hex);
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    out[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return out;
}

const EMPTY_STATE: CompactedState = {
  lastUpdate: 0,
  overallUp: 0,
  overallDown: 0,
  incident: {},
  latency: {},
};

// Never throws: an empty or half-written store renders as "no data", not a 500, and an outage is when the store is most likely odd.
export function parseState(raw: string | null): CompactedState {
  if (!raw) return EMPTY_STATE;
  try {
    const parsed = JSON.parse(raw) as Partial<CompactedState>;
    return {
      lastUpdate: parsed.lastUpdate ?? 0,
      overallUp: parsed.overallUp ?? 0,
      overallDown: parsed.overallDown ?? 0,
      incident: parsed.incident ?? {},
      latency: parsed.latency ?? {},
    };
  } catch {
    return EMPTY_STATE;
  }
}

export function parseMeta(raw: string | null): PageMeta | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PageMeta>;
    if (!Array.isArray(parsed.monitors)) return null;
    return {
      title: parsed.title,
      since: typeof parsed.since === 'number' && parsed.since > 0 ? parsed.since : undefined,
      group: parsed.group,
      // Only `since` is normalized: a bad timestamp would poison every day cell and the uptime denominator.
      monitors: parsed.monitors.map((monitor) => ({
        ...monitor,
        since:
          typeof monitor?.since === 'number' && monitor.since > 0
            ? monitor.since
            : undefined,
      })),
      maintenances: Array.isArray(parsed.maintenances) ? parsed.maintenances : [],
    };
  } catch {
    return null;
  }
}

export function incidentCount(state: CompactedState, id: string): number {
  return state.incident[id]?.start.length ?? 0;
}

export function getIncident(
  state: CompactedState,
  id: string,
  index: number,
): IncidentRecord | null {
  const column = state.incident[id];
  if (!column || index < 0 || index >= column.start.length) return null;
  return {
    start: column.start[index],
    end: column.end[index],
    error: column.error[index],
  };
}

export function isSentinel(incident: IncidentRecord): boolean {
  return incident.error[0] === SENTINEL_ERROR;
}

// `start` is an array and `end` a scalar: a changed error inside an open incident pushes another start, so the outage began at the first.
export function incidentDuration(incident: IncidentRecord, now: number): number {
  return Math.max(0, (incident.end ?? now) - incident.start[0]);
}

export function latencyCount(state: CompactedState, id: string): number {
  const series = state.latency[id];
  return series ? series.ping.length / 4 : 0;
}

// The upstream accessor slices unguarded and throws on a monitor with no samples yet.
export function lastLatency(state: CompactedState, id: string): LatencyRecord | null {
  if (latencyCount(state, id) === 0) return null;
  const series = state.latency[id];
  return {
    time: new Uint32Array(hexToBytes(series.time.slice(-8)).buffer)[0],
    ping: new Uint16Array(hexToBytes(series.ping.slice(-4)).buffer)[0],
    loc: series.loc.v[series.loc.v.length - 1],
  };
}

export function latencySeries(state: CompactedState, id: string): LatencyRecord[] {
  const series = state.latency[id];
  if (!series) return [];
  const times = new Uint32Array(hexToBytes(series.time).buffer);
  const pings = new Uint16Array(hexToBytes(series.ping).buffer);
  const locations: string[] = [];
  series.loc.c.forEach((count, index) => {
    for (let i = 0; i < count; i++) locations.push(series.loc.v[index]);
  });
  const length = Math.min(times.length, pings.length);
  const out: LatencyRecord[] = [];
  for (let i = 0; i < length; i++) {
    out.push({ time: times[i], ping: pings[i], loc: locations[i] ?? '' });
  }
  return out;
}

export type Incident = {
  monitorId: string;
  monitorName: string;
  start: number;
  end: number | null;
  error: string;
  durationSeconds: number;
};

export const UPTIME_BAR_DAYS = 90;
const DAY = 24 * 60 * 60;

// `unknown` is the checker not yet watching, not a degraded state: a bar must not paint unwatched days green.
export type DayStatus = 'up' | 'partial' | 'down' | 'unknown';

export type DayCell = {
  start: number;
  status: DayStatus;
  downSeconds: number;
  observedSeconds: number;
};

const DOWN_SHARE = 0.3;

function dayCells(
  incidents: IncidentRecord[],
  since: number | undefined,
  now: number,
): DayCell[] {
  const today = Math.floor(now / DAY) * DAY;
  const cells: DayCell[] = [];

  for (let i = UPTIME_BAR_DAYS - 1; i >= 0; i--) {
    const start = today - i * DAY;
    const end = Math.min(start + DAY, now);
    // Nothing can be said about a day that ended before the checker existed, or has not started.
    const from = since === undefined ? end : Math.max(start, since);
    const observedSeconds = Math.max(0, end - from);

    if (observedSeconds <= 0) {
      cells.push({ start, status: 'unknown', downSeconds: 0, observedSeconds: 0 });
      continue;
    }

    let downSeconds = 0;
    for (const incident of incidents) {
      const incidentEnd = incident.end ?? now;
      const overlap = Math.min(end, incidentEnd) - Math.max(from, incident.start[0]);
      if (overlap > 0) downSeconds += overlap;
    }

    const share = downSeconds / observedSeconds;
    const status: DayStatus =
      downSeconds === 0 ? 'up' : share < DOWN_SHARE ? 'partial' : 'down';
    cells.push({ start, status, downSeconds, observedSeconds });
  }

  return cells;
}

export type MonitorView = {
  id: string;
  name: string;
  tooltip?: string;
  link?: string;
  up: boolean;
  downSince: number | null;
  error: string | null;
  latencyMs: number | null;
  location: string | null;
  uptime: number | null;
  observedDays: number;
  // Response times only: the whole series is serialized into the page, and timestamps and colo codes would triple it.
  series: number[];
  seriesSeconds: number;
  days: DayCell[];
};

export type MonitorGroup = {
  label: string;
  monitors: MonitorView[];
};

export type StatusView = {
  lastUpdate: number;
  monitors: MonitorView[];
  // Empty when the store carries no groups, which means one flat list, not invented headings.
  groups: MonitorGroup[];
  incidents: Incident[];
  allUp: boolean;
  since?: number;
  downCount: number;
  empty: boolean;
};

function realIncidents(state: CompactedState, id: string): IncidentRecord[] {
  const out: IncidentRecord[] = [];
  for (let i = 0; i < incidentCount(state, id); i++) {
    const incident = getIncident(state, id, i);
    if (incident && !isSentinel(incident)) out.push(incident);
  }
  return out;
}

// Uptime over the window actually watched, not the retention window, so it agrees with the bar beside it.
// Null when nothing has been observed: a confident 100% would be wrong.
function uptimeFraction(
  incidents: IncidentRecord[],
  since: number | undefined,
  now: number,
): number | null {
  if (since === undefined) return null;
  const windowStart = Math.max(since, now - HISTORY_WINDOW_SECONDS);
  const observed = now - windowStart;
  if (observed <= 0) return null;

  let down = 0;
  for (const incident of incidents) {
    const start = Math.max(incident.start[0], windowStart);
    const end = incident.end ?? now;
    if (end > start) down += end - start;
  }
  return Math.max(0, Math.min(1, 1 - down / observed));
}

export function buildView(
  state: CompactedState,
  meta: PageMeta | null,
  ids: readonly string[],
  now: number,
): StatusView {
  const labels = new Map((meta?.monitors ?? []).map((m) => [m.id, m]));

  const deploymentSince = meta?.since;

  const monitors: MonitorView[] = ids.map((id) => {
    const label = labels.get(id);
    // Per monitor, falling back to the deployment's start. A monitor's own value must win, or a recently added target is painted green for days it did not exist.
    const since = label?.since ?? deploymentSince;
    const incidents = realIncidents(state, id);
    const samples = latencySeries(state, id);
    const last = getIncident(state, id, incidentCount(state, id) - 1);
    const open = last && !isSentinel(last) && last.end === null ? last : null;
    const latency = lastLatency(state, id);

    return {
      id,
      // The id, not a blank, keeps a monitor renamed in the checker visible.
      name: label?.name ?? id,
      tooltip: label?.tooltip,
      link: label?.statusPageLink,
      up: open === null,
      downSince: open ? open.start[0] : null,
      error: open ? open.error[open.error.length - 1] : null,
      latencyMs: latency?.ping ?? null,
      location: resolveLocation(latency?.loc ?? null),
      uptime: uptimeFraction(incidents, since, now),
      observedDays:
        since === undefined
          ? 0
          : Math.min(
              UPTIME_BAR_DAYS,
              Math.max(1, Math.round((now - since) / DAY)),
            ),
      series: samples.map((sample) => sample.ping),
      seriesSeconds:
        samples.length > 1 ? samples[samples.length - 1].time - samples[0].time : 0,
      days: dayCells(incidents, since, now),
    };
  });

  const incidents: Incident[] = [];
  for (const monitor of monitors) {
    for (const incident of realIncidents(state, monitor.id)) {
      incidents.push({
        monitorId: monitor.id,
        monitorName: monitor.name,
        start: incident.start[0],
        end: incident.end,
        error: incident.error[incident.error.length - 1],
        durationSeconds: incidentDuration(incident, now),
      });
    }
  }
  incidents.sort((a, b) => b.start - a.start);

  const downCount = monitors.filter((m) => !m.up).length;

  // Only groups that still hold something after `ids` has filtered the set: no heading over nothing.
  const byId = new Map(monitors.map((monitor) => [monitor.id, monitor]));
  const groups: MonitorGroup[] = Object.entries(meta?.group ?? {})
    .map(([label, groupIds]) => ({
      label,
      monitors: groupIds.map((id) => byId.get(id)).filter((m): m is MonitorView => !!m),
    }))
    .filter((group) => group.monitors.length > 0);

  return {
    lastUpdate: state.lastUpdate,
    monitors,
    groups,
    incidents,
    // The deployment's, not a monitor's: the feed dates "nothing has ever gone wrong" from it.
    since: deploymentSince,
    allUp: downCount === 0,
    downCount,
    empty: state.lastUpdate === 0,
  };
}
