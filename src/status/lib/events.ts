import type { Incident } from './state';

// Grouping is presentation only: two monitors watching one URL write two identical incidents, but the store keeps one record per monitor for the uptime bar, and `/api/data` publishes them unchanged.

export type StatusEvent = {
  start: number;
  end: number | null;
  durationSeconds: number;
  gapSeconds: number;
  monitorIds: string[];
  monitorNames: string[];
  error: string;
};

// Wider than one checker pass (monitors failing on one tick are stamped seconds apart), narrower than a minute doubled, so it cannot swallow a separate outage on the next tick.
const SAME_EVENT_SECONDS = 90;

// Same event: close start and same error text. Different errors are two things happening, and merging would hide one cause.
export function groupIncidents(incidents: Incident[]): StatusEvent[] {
  const events: StatusEvent[] = [];

  for (const incident of incidents) {
    const match = events.find(
      (event) =>
        Math.abs(event.start - incident.start) <= SAME_EVENT_SECONDS &&
        event.error === incident.error,
    );

    if (match) {
      match.monitorIds.push(incident.monitorId);
      match.monitorNames.push(incident.monitorName);
      // Open until the last one recovers.
      match.start = Math.min(match.start, incident.start);
      match.end =
        match.end === null || incident.end === null
          ? null
          : Math.max(match.end, incident.end);
      match.durationSeconds = Math.max(match.durationSeconds, incident.durationSeconds);
      match.gapSeconds = Math.max(match.gapSeconds, incident.gapSeconds);
      continue;
    }

    events.push({
      start: incident.start,
      end: incident.end,
      durationSeconds: incident.durationSeconds,
      gapSeconds: incident.gapSeconds,
      monitorIds: [incident.monitorId],
      monitorNames: [incident.monitorName],
      error: incident.error,
    });
  }

  return events;
}

// The checker's strings describe the check (`Expected codes: 2xx, Got: 502`); unrecognized text passes through, so a new failure mode is verbose, not invisible.
export function describeCause(error: string): string {
  const status = /Got:\s*(\d{3})/.exec(error)?.[1];
  if (status) return `HTTP ${status}`;
  if (error.includes('keyword')) return 'Unhealthy response';
  if (/timeout|timed out|aborted/i.test(error)) return 'No response';
  return error;
}

export function joinNames(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
