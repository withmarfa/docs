import type { Incident, StatusView } from './state';
import { SITE_URL } from './api';
import { formatAbsolute, formatDuration } from './format';
import { describeCause, groupIncidents, joinNames } from './events';
import { statusHeadline } from './headline';

// The grace period as the checker applies it: its test is `now - start >= gracePeriod * 60 - 30`, not a round 180, and a feed thresholded at 180 would publish incidents the checker stayed silent about. Derived, not written as 150, so the two move together.
export const GRACE_PERIOD_MINUTES = 3;
export const FEED_THRESHOLD_SECONDS = GRACE_PERIOD_MINUTES * 60 - 30;

// Not "an incident": a hand-written maintenance notice is a likely third source, so the shape knows nothing of its origin.
export type FeedEntry = {
  id: string;
  title: string;
  published: number;
  updated: number;
  summary: string;
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function iso(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toISOString();
}

// Incidents that outlived the grace period, the line the checker's notifier draws; against the real history it returns nothing, and `currentStatusEntry` keeps the document from being empty.
// Grouped as the page groups: two monitors watch one URL, so an unfiltered feed announced every outage twice.
// `stopped` is the checker having stopped writing: an open incident is then what the last check found, and `now` is the last check's time.
export function incidentsToEntries(
  incidents: Incident[],
  now: number,
  stopped = false,
): FeedEntry[] {
  return groupIncidents(incidents)
    .filter((event) => event.durationSeconds >= FEED_THRESHOLD_SECONDS)
    .map((event) => {
      const resolved = event.end !== null;
      const names = joinNames(event.monitorNames);
      const plural = event.monitorNames.length > 1;
      const duration = formatDuration(event.durationSeconds);
      const cause = describeCause(event.error);
      const ongoing = !resolved && !stopped;
      const unwatched =
        event.gapSeconds > 0 ? ` Checks stopped for ${formatDuration(event.gapSeconds)} of this.` : '';
      return {
        // Sorted, so the checker's walk order cannot change an entry's identity between polls.
        id: `tag:marfa.so,2026:status/${[...event.monitorIds].sort().join('+')}/${event.start}`,
        title: resolved
          ? `${names} recovered`
          : stopped
            ? `${names} ${plural ? 'were' : 'was'} unavailable at the last check`
            : `${names} ${plural ? 'are' : 'is'} unavailable`,
        published: event.start,
        updated: event.end ?? now,
        summary:
          (resolved
            ? `${names} ${plural ? 'were' : 'was'} unavailable for ${duration}. ${cause}.`
            : ongoing
              ? `${names} ${plural ? 'have' : 'has'} been unavailable for ${duration}. ${cause}.`
              : `${names} had been unavailable for ${duration} when checks stopped. ${cause}.`) +
          unwatched,
      };
    });
}

// When checking resumed after a gap counts as a change: without it, a reader who saw "Checks have stopped" would never be told it recovered.
function stateChangedAt(view: StatusView): number {
  const resumedAt = Math.max(0, ...view.gaps.map((gap) => gap.end));

  const open = view.incidents.filter((incident) => incident.end === null);
  if (open.length > 0) {
    return Math.max(resumedAt, Math.min(...open.map((incident) => incident.start)));
  }

  const ended = view.incidents
    .map((incident) => incident.end)
    .filter((end): end is number => end !== null);
  if (ended.length > 0) return Math.max(resumedAt, ...ended);

  // Nothing has ever gone wrong here, so the run began when watching did.
  return Math.max(resumedAt, view.since ?? view.lastUpdate);
}

// What is true right now, as an entry, so a subscribe link never leads to an empty document.
// The id and `updated` are the moment the state last changed, not `now`: a moved `updated` is news to a feed reader, so `now` would announce "all systems operational" on every poll.
// A stopped checker's entry is dated by its last check, which cannot move until it writes again.
export function currentStatusEntry(view: StatusView): FeedEntry | null {
  if (view.empty) return null;

  const { title } = statusHeadline(view);

  if (view.stale) {
    return {
      id: `tag:marfa.so,2026:status/stopped/${view.lastUpdate}`,
      title,
      published: view.lastUpdate,
      updated: view.lastUpdate,
      summary: `The last check ran on ${formatAbsolute(view.lastUpdate)}. Nothing has been checked since, so the status of ${joinNames(
        view.monitors.map((monitor) => monitor.name),
      )} is not known.`,
    };
  }

  const changedAt = stateChangedAt(view);
  const total = view.monitors.length;
  const down = view.monitors.filter((monitor) => monitor.status === 'down');
  const unchecked = view.monitors.filter((monitor) => monitor.status === 'unchecked');
  const since = formatAbsolute(changedAt);

  return {
    id: `tag:marfa.so,2026:status/state/${changedAt}`,
    title,
    published: changedAt,
    updated: changedAt,
    summary:
      down.length > 0
        ? `${down.map((monitor) => monitor.name).join(', ')} ${
            down.length === 1 ? 'is' : 'are'
          } not responding, since ${since}.`
        : unchecked.length > 0
          ? `No check has run yet for ${joinNames(unchecked.map((monitor) => monitor.name))}.`
          : `All ${total} systems have been responding normally since ${since}.`,
  };
}

// The state entry sorts ahead of an incident opened in the same second, because the sort is stable and it goes in first.
export function feedEntries(view: StatusView, now: number): FeedEntry[] {
  const current = currentStatusEntry(view);
  const entries = current ? [current] : [];
  entries.push(...incidentsToEntries(view.incidents, view.stale ? view.lastUpdate : now, view.stale));
  return entries.sort((a, b) => b.published - a.published);
}

// Atom, hand-rolled: a dependency conflicts with the lockfile of every concurrent worktree.
export function buildAtomFeed(entries: FeedEntry[], now: number): string {
  const updated = entries.length > 0 ? Math.max(...entries.map((e) => e.updated)) : now;

  const items = entries
    .map(
      (entry) => `  <entry>
    <title>${escapeXml(entry.title)}</title>
    <id>${escapeXml(entry.id)}</id>
    <link href="${SITE_URL}/"/>
    <published>${iso(entry.published)}</published>
    <updated>${iso(entry.updated)}</updated>
    <summary type="text">${escapeXml(entry.summary)}</summary>
  </entry>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Marfa Status</title>
  <subtitle>Current status and incidents for Marfa.</subtitle>
  <id>tag:marfa.so,2026:status</id>
  <link href="${SITE_URL}/"/>
  <link rel="self" href="${SITE_URL}/feed.xml"/>
  <updated>${iso(updated)}</updated>
${items}${items ? '\n' : ''}</feed>
`;
}
