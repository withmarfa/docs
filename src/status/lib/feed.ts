import type { Incident, StatusView } from './state';
import { SITE_URL } from './api';
import { formatAbsolute, formatDuration } from './format';
import { describeCause, groupIncidents, joinNames } from './events';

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
export function incidentsToEntries(incidents: Incident[], now: number): FeedEntry[] {
  return groupIncidents(incidents)
    .filter((event) => (event.end ?? now) - event.start >= FEED_THRESHOLD_SECONDS)
    .map((event) => {
      const resolved = event.end !== null;
      const names = joinNames(event.monitorNames);
      const plural = event.monitorNames.length > 1;
      return {
        // Sorted, so the checker's walk order cannot change an entry's identity between polls.
        id: `tag:marfa.so,2026:status/${[...event.monitorIds].sort().join('+')}/${event.start}`,
        title: resolved
          ? `${names} recovered`
          : `${names} ${plural ? 'are' : 'is'} unavailable`,
        published: event.start,
        updated: event.end ?? now,
        summary: resolved
          ? `${names} ${plural ? 'were' : 'was'} unavailable for ${formatDuration(
              event.durationSeconds,
            )}. ${describeCause(event.error)}.`
          : `${names} ${plural ? 'have' : 'has'} been unavailable for ${formatDuration(
              event.durationSeconds,
            )}. ${describeCause(event.error)}.`,
      };
    });
}

function stateChangedAt(view: StatusView): number | null {
  if (view.empty) return null;

  const open = view.incidents.filter((incident) => incident.end === null);
  if (open.length > 0) return Math.min(...open.map((incident) => incident.start));

  const ended = view.incidents
    .map((incident) => incident.end)
    .filter((end): end is number => end !== null);
  if (ended.length > 0) return Math.max(...ended);

  // Nothing has ever gone wrong here, so the run began when watching did.
  return view.since ?? view.lastUpdate;
}

// What is true right now, as an entry, so a subscribe link never leads to an empty document.
// The id and `updated` are the moment the state last changed, not `now`: a moved `updated` is news to a feed reader, so `now` would announce "all systems operational" on every poll.
export function currentStatusEntry(view: StatusView): FeedEntry | null {
  const changedAt = stateChangedAt(view);
  if (changedAt === null) return null;

  const total = view.monitors.length;
  const down = view.monitors.filter((monitor) => !monitor.up);
  const since = formatAbsolute(changedAt);

  return {
    id: `tag:marfa.so,2026:status/state/${changedAt}`,
    title: view.allUp
      ? 'All systems operational'
      : `${down.length} of ${total} systems down`,
    published: changedAt,
    updated: changedAt,
    summary: view.allUp
      ? `All ${total} systems have been responding normally since ${since}.`
      : `${down.map((monitor) => monitor.name).join(', ')} ${
          down.length === 1 ? 'is' : 'are'
        } not responding, since ${since}.`,
  };
}

// The state entry sorts ahead of an incident opened in the same second, because the sort is stable and it goes in first.
export function feedEntries(view: StatusView, now: number): FeedEntry[] {
  const current = currentStatusEntry(view);
  const entries = current ? [current] : [];
  entries.push(...incidentsToEntries(view.incidents, now));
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
