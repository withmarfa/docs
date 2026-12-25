import type { CompactedState, Gap, IncidentRecord, LatencyRecord, PageMeta } from './types';
import { resolveLocation } from './colo';
import { PUBLIC_MONITOR_NAMES } from '../../lib/shared';

// The binding lives in `store.ts`, so this module is tested without a Workers runtime.

// The monitors this page renders and its JSON endpoint reports; the store keeps labels for retired ones.
// Defined outside this target because the docs navbar indicator reads the same list.
export { PUBLIC_MONITORS } from '../../lib/shared';

// Retention in the checker, and so the widest window we can report.
export const HISTORY_WINDOW_SECONDS = 90 * 24 * 60 * 60;

// The checker writes every 180 seconds, and three missed writes mean it has stopped. `.github/scripts/check-store-freshness.sh` uses the same figures, and a test keeps them equal.
export const WRITE_INTERVAL_SECONDS = 180;
export const STALE_AFTER_SECONDS = 3 * WRITE_INTERVAL_SECONDS;

// An empty store has no last check to be old. A stamp more than one write interval ahead of the clock is a broken clock, not a fresh check; a few seconds ahead is two clocks disagreeing.
export function isStale(lastUpdate: number, now: number): boolean {
  return (
    lastUpdate > 0 &&
    (now - lastUpdate > STALE_AFTER_SECONDS || lastUpdate - now > WRITE_INTERVAL_SECONDS)
  );
}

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
    const { lastUpdate } = parsed;
    return {
      // Anything but a positive number is no check recorded: a string or a negative would compare as fresh.
      lastUpdate:
        typeof lastUpdate === 'number' && Number.isFinite(lastUpdate) && lastUpdate > 0
          ? lastUpdate
          : 0,
      overallUp: parsed.overallUp ?? 0,
      overallDown: parsed.overallDown ?? 0,
      incident: parsed.incident ?? {},
      latency: parsed.latency ?? {},
    };
  } catch {
    return EMPTY_STATE;
  }
}

// Entry by entry, so one bad entry does not hide the rest.
export function parseGaps(raw: unknown): Gap[] {
  if (!Array.isArray(raw)) return [];
  const valid: Gap[] = [];
  for (const entry of raw) {
    const start: unknown = entry?.start;
    const end: unknown = entry?.end;
    if (
      typeof start === 'number' &&
      typeof end === 'number' &&
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start >= 0 &&
      end > start
    ) {
      valid.push({ start, end });
    }
  }
  return valid;
}

// Overlapping spans become one, so adding the seconds inside each never counts a second twice.
function mergeGaps(gaps: Gap[]): Gap[] {
  const merged: Gap[] = [];
  for (const gap of [...gaps].sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1];
    if (last && gap.start <= last.end) last.end = Math.max(last.end, gap.end);
    else merged.push({ ...gap });
  }
  return merged;
}

function gapSecondsWithin(gaps: Gap[], from: number, to: number): number {
  let seconds = 0;
  for (const gap of gaps) {
    seconds += Math.max(0, Math.min(to, gap.end) - Math.max(from, gap.start));
  }
  return seconds;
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
      gaps: parseGaps(parsed.gaps),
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
// Watched time only: the checker closes an incident that was open when checking stopped at its first check afterwards, so the raw span can include a gap.
export function incidentDuration(
  incident: IncidentRecord,
  now: number,
  gaps: Gap[] = [],
): number {
  const start = incident.start[0];
  const end = incident.end ?? now;
  return Math.max(0, end - start - gapSecondsWithin(gaps, start, end));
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
  // Watched time only, so an incident that spans a gap does not report the gap as downtime.
  durationSeconds: number;
  gapSeconds: number;
};

export const UPTIME_BAR_DAYS = 90;
const DAY = 24 * 60 * 60;

// `unknown` is nobody watching, whether the checker did not exist yet or had stopped: a bar must not paint unwatched days green.
export type DayStatus = 'up' | 'partial' | 'down' | 'unknown';

export type DayCell = {
  start: number;
  status: DayStatus;
  downSeconds: number;
  observedSeconds: number;
  // Time in this day that the checker was known not to be running.
  gapSeconds: number;
};

const DOWN_SHARE = 0.3;

// Downtime inside a gap is not downtime anyone saw, and an incident can span one.
function downtimeWithin(
  incident: IncidentRecord,
  from: number,
  to: number,
  now: number,
  gaps: Gap[],
): number {
  const start = Math.max(from, incident.start[0]);
  const end = Math.min(to, incident.end ?? now);
  return end > start ? end - start - gapSecondsWithin(gaps, start, end) : 0;
}

function dayCells(
  incidents: IncidentRecord[],
  since: number | undefined,
  now: number,
  gaps: Gap[],
): DayCell[] {
  const today = Math.floor(now / DAY) * DAY;
  const cells: DayCell[] = [];

  for (let i = UPTIME_BAR_DAYS - 1; i >= 0; i--) {
    const start = today - i * DAY;
    const end = Math.min(start + DAY, now);
    // Nothing can be said about a day that ended before the checker existed, or has not started.
    const from = since === undefined ? end : Math.max(start, since);
    const gapSeconds = from < end ? gapSecondsWithin(gaps, from, end) : 0;
    const observedSeconds = Math.max(0, end - from - gapSeconds);

    if (observedSeconds <= 0) {
      cells.push({ start, status: 'unknown', downSeconds: 0, observedSeconds: 0, gapSeconds });
      continue;
    }

    let downSeconds = 0;
    for (const incident of incidents) {
      downSeconds += downtimeWithin(incident, from, end, now, gaps);
    }

    const share = downSeconds / observedSeconds;
    // An outage can begin on the tick before checks stop, with no watched second: still not a day without an incident.
    const began = incidents.some(({ start: [at] }) => at >= from && at < start + DAY);
    const status: DayStatus =
      share >= DOWN_SHARE ? 'down' : downSeconds > 0 || began ? 'partial' : 'up';
    cells.push({ start, status, downSeconds, observedSeconds, gapSeconds });
  }

  return cells;
}

// `unchecked` is a monitor the store has no check for: not up, and not counted as up.
export type MonitorStatus = 'up' | 'down' | 'unchecked';

export type MonitorView = {
  id: string;
  name: string;
  tooltip?: string;
  link?: string;
  status: MonitorStatus;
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
  // The times the checker reported it was not running; the stretch since a stopped checker's last write is `stale`, not here.
  gaps: Gap[];
  // The checker has not written for `STALE_AFTER_SECONDS`: every monitor's status is its last known one.
  stale: boolean;
  allUp: boolean;
  since?: number;
  downCount: number;
  uncheckedCount: number;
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

// A sample or a real incident each prove a check ran. The re-seeded placeholder proves nothing about this monitor.
export function isChecked(state: CompactedState, id: string): boolean {
  return latencyCount(state, id) > 0 || realIncidents(state, id).length > 0;
}

// Null when nothing has been watched: a confident 100% would be wrong.
function watchedWindow(
  since: number | undefined,
  now: number,
  gaps: Gap[],
): { start: number; seconds: number } | null {
  if (since === undefined) return null;
  const start = Math.max(since, now - HISTORY_WINDOW_SECONDS);
  const seconds = now - start - gapSecondsWithin(gaps, start, now);
  return seconds > 0 ? { start, seconds } : null;
}

// Uptime over the time actually watched, not the retention window, so it agrees with the bar beside it.
function uptimeFraction(
  incidents: IncidentRecord[],
  window: { start: number; seconds: number } | null,
  now: number,
  gaps: Gap[],
): number | null {
  if (window === null) return null;

  let down = 0;
  for (const incident of incidents) {
    down += downtimeWithin(incident, window.start, now, now, gaps);
  }
  return Math.max(0, Math.min(1, 1 - down / window.seconds));
}

export function buildView(
  state: CompactedState,
  meta: PageMeta | null,
  ids: readonly string[],
  now: number,
): StatusView {
  const labels = new Map((meta?.monitors ?? []).map((m) => [m.id, m]));

  const deploymentSince = meta?.since;
  const empty = state.lastUpdate === 0;
  const stale = isStale(state.lastUpdate, now);
  const gaps = mergeGaps(meta?.gaps ?? []);
  // The time since a stopped checker's last write is as unwatched as a gap it has not yet reported.
  const unwatched = stale ? mergeGaps([...gaps, { start: state.lastUpdate, end: now }]) : gaps;

  const monitors: MonitorView[] = ids.map((id) => {
    const label = labels.get(id);
    const checked = isChecked(state, id);
    // Per monitor, falling back to the deployment's start. A monitor's own value must win, or a recently added target is painted green for days it did not exist.
    // A monitor with no check yet has watched nothing, so it has no start.
    const since = checked ? (label?.since ?? deploymentSince) : undefined;
    const incidents = realIncidents(state, id);
    const samples = latencySeries(state, id);
    const last = getIncident(state, id, incidentCount(state, id) - 1);
    const open = last && !isSentinel(last) && last.end === null ? last : null;
    const latency = lastLatency(state, id);
    const window = watchedWindow(since, now, unwatched);

    return {
      id,
      // The id, not a blank, keeps a monitor renamed in the checker visible.
      name: label?.name ?? PUBLIC_MONITOR_NAMES[id] ?? id,
      tooltip: label?.tooltip,
      link: label?.statusPageLink,
      status: !checked ? 'unchecked' : open ? 'down' : 'up',
      downSince: open ? open.start[0] : null,
      error: open ? open.error[open.error.length - 1] : null,
      latencyMs: latency?.ping ?? null,
      location: resolveLocation(latency?.loc ?? null),
      uptime: uptimeFraction(incidents, window, now, unwatched),
      observedDays: window
        ? Math.min(UPTIME_BAR_DAYS, Math.max(1, Math.round(window.seconds / DAY)))
        : 0,
      series: samples.map((sample) => sample.ping),
      seriesSeconds:
        samples.length > 1 ? samples[samples.length - 1].time - samples[0].time : 0,
      days: dayCells(incidents, since, now, unwatched),
    };
  });

  const incidents: Incident[] = [];
  for (const monitor of monitors) {
    for (const incident of realIncidents(state, monitor.id)) {
      // Not `now` while stopped: nobody knows the outage went on after the last check.
      const end = incident.end ?? (stale ? state.lastUpdate : now);
      incidents.push({
        monitorId: monitor.id,
        monitorName: monitor.name,
        start: incident.start[0],
        end: incident.end,
        error: incident.error[incident.error.length - 1],
        durationSeconds: incidentDuration(incident, now, unwatched),
        gapSeconds: gapSecondsWithin(unwatched, incident.start[0], end),
      });
    }
  }
  incidents.sort((a, b) => b.start - a.start);

  const downCount = monitors.filter((m) => m.status === 'down').length;
  const uncheckedCount = monitors.filter((m) => m.status === 'unchecked').length;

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
    gaps,
    stale,
    // The deployment's, not a monitor's: the feed dates "nothing has ever gone wrong" from it.
    since: deploymentSince,
    allUp: !empty && !stale && downCount === 0 && uncheckedCount === 0,
    downCount,
    uncheckedCount,
    empty,
  };
}
