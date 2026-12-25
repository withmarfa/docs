import { describe, expect, it } from 'vitest';
import {
  FEED_THRESHOLD_SECONDS,
  buildAtomFeed,
  currentStatusEntry,
  feedEntries,
  incidentsToEntries,
} from './feed';
import { checkedAt, syntheticState } from './fixtures/synthetic';
import { formatAbsolute } from './format';
import { buildView } from './state';
import type { Incident, MonitorView, StatusView } from './state';

const NOW = 1_788_652_000;

function incident(over: Partial<Incident> = {}): Incident {
  return {
    monitorId: 'alpha',
    monitorName: 'Alpha service',
    start: NOW - 600,
    end: NOW - 300,
    error: 'Expected codes: 2xx, Got: 502',
    durationSeconds: 300,
    gapSeconds: 0,
    ...over,
  };
}

function monitor(over: Partial<MonitorView> = {}): MonitorView {
  return {
    id: 'alpha',
    name: 'Alpha service',
    status: 'up',
    downSince: null,
    error: null,
    latencyMs: 40,
    location: 'LHR',
    uptime: 1,
    observedDays: 5,
    series: [],
    seriesSeconds: 0,
    days: [],
    ...over,
  };
}

function view(over: Partial<StatusView> = {}): StatusView {
  const monitors = over.monitors ?? [monitor(), monitor({ id: 'docs', name: 'Docs' })];
  const downCount = monitors.filter((m) => m.status === 'down').length;
  const uncheckedCount = monitors.filter((m) => m.status === 'unchecked').length;
  const stale = over.stale ?? false;
  return {
    lastUpdate: NOW,
    monitors,
    groups: [],
    incidents: [],
    gaps: [],
    stale,
    allUp: !stale && downCount === 0 && uncheckedCount === 0,
    since: NOW - 5 * 86_400,
    downCount,
    uncheckedCount,
    empty: false,
    ...over,
  };
}

describe('what reaches the feed', () => {
  // The checker's configuration says three minutes but its arithmetic says 150 seconds.
  it('uses the threshold the checker actually applies, not the configured one', () => {
    expect(FEED_THRESHOLD_SECONDS).toBe(150);
  });

  it('publishes an incident that outlived the grace period, once resolved', () => {
    const entries = incidentsToEntries([incident()], NOW);
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe('Alpha service recovered');
    expect(entries[0].summary).toContain('5 minutes');
    expect(entries[0].published).toBe(NOW - 600);
    expect(entries[0].updated).toBe(NOW - 300);
  });

  it('publishes an incident that is still open', () => {
    const entries = incidentsToEntries(
      [incident({ end: null, start: NOW - 600, durationSeconds: 600 })],
      NOW,
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe('Alpha service is unavailable');
    expect(entries[0].updated).toBe(NOW);
  });

  // Every public incident in the real history is one of these, so this filter is why none has been published.
  it('says nothing about a single failed check', () => {
    const entries = incidentsToEntries(
      [incident({ start: NOW - 60, end: NOW, durationSeconds: 60 })],
      NOW,
    );
    expect(entries).toEqual([]);
  });

  it.each([
    [FEED_THRESHOLD_SECONDS - 1, 0],
    [FEED_THRESHOLD_SECONDS, 1],
  ])('an outage of %i seconds yields %i entries', (duration, expected) => {
    const entries = incidentsToEntries(
      [incident({ start: NOW - duration, end: NOW, durationSeconds: duration })],
      NOW,
    );
    expect(entries).toHaveLength(expected);
  });

  it('measures an open incident against now rather than against its end', () => {
    const entries = incidentsToEntries(
      [
        incident({
          start: NOW - FEED_THRESHOLD_SECONDS,
          end: null,
          durationSeconds: FEED_THRESHOLD_SECONDS,
        }),
      ],
      NOW,
    );
    expect(entries).toHaveLength(1);
  });

  // The checker closes an incident that was open when it stopped at its first check afterwards, so its span can be months of nobody watching.
  it('weighs an incident by the time it was watched, not by the span a gap stretches', () => {
    const spanning = incident({
      start: NOW - 90 * 86_400,
      end: NOW,
      durationSeconds: 60,
      gapSeconds: 90 * 86_400 - 60,
    });
    expect(incidentsToEntries([spanning], NOW)).toEqual([]);
  });

  it('says how long checks stopped during an incident that was watched long enough to list', () => {
    const spanning = incident({
      start: NOW - 90 * 86_400,
      end: NOW,
      durationSeconds: 600,
      gapSeconds: 90 * 86_400 - 600,
    });
    const [entry] = incidentsToEntries([spanning], NOW);
    expect(entry.summary).toContain('unavailable for 10 minutes.');
    expect(entry.summary).toContain('Checks stopped for 89 days 23 hours of this.');
    expect(incidentsToEntries([incident({ end: NOW })], NOW)[0].summary).not.toContain('stopped');
  });

  it('gives an incident a stable id, so a reader does not see it twice', () => {
    const first = incidentsToEntries([incident({ end: null })], NOW);
    const later = incidentsToEntries([incident({ end: NOW })], NOW + 5000);
    expect(first[0].id).toBe(later[0].id);
    expect(first[0].title).not.toBe(later[0].title);
  });
});

describe('the Atom document', () => {
  it('is well-formed and self-describing when empty', () => {
    const xml = buildAtomFeed([], NOW);
    expect(xml).toContain('<?xml version="1.0" encoding="utf-8"?>');
    expect(xml).toContain('<feed xmlns="http://www.w3.org/2005/Atom">');
    expect(xml).toContain('<id>tag:marfa.so,2026:status</id>');
    expect(xml).toContain('rel="self"');
    expect(xml).not.toContain('<entry>');
    expect(xml.trimEnd().endsWith('</feed>')).toBe(true);
  });

  it('carries one entry per published incident', () => {
    const xml = buildAtomFeed(incidentsToEntries([incident()], NOW), NOW);
    expect(xml.match(/<entry>/g)).toHaveLength(1);
    expect(xml).toContain('<title>Alpha service recovered</title>');
  });

  // Error text comes from an upstream response and lands inside an element.
  it('escapes markup that arrives in an error message', () => {
    const xml = buildAtomFeed(
      incidentsToEntries([incident({ error: '<script>&"bad"</script>' })], NOW),
      NOW,
    );
    expect(xml).not.toContain('<script>');
    expect(xml).toContain('&lt;script&gt;&amp;&quot;bad&quot;&lt;/script&gt;');
  });

  it('stamps the document with the most recent entry it carries', () => {
    const xml = buildAtomFeed(incidentsToEntries([incident()], NOW), NOW);
    expect(xml).toContain(`<updated>${new Date((NOW - 300) * 1000).toISOString()}</updated>`);
  });
});
describe('the state of things, as an entry', () => {
  it('says all is well when nothing is open, dated from when watching began', () => {
    const entry = currentStatusEntry(view());
    expect(entry?.title).toBe('All systems operational');
    expect(entry?.published).toBe(NOW - 5 * 86_400);
    expect(entry?.summary).toContain('All 2 systems');
  });

  it('names what is down, and how many', () => {
    const entry = currentStatusEntry(
      view({
        monitors: [monitor({ status: 'down', downSince: NOW - 400 }), monitor({ id: 'docs', name: 'Docs' })],
        incidents: [incident({ end: null, start: NOW - 400 })],
      }),
    );
    expect(entry?.title).toBe('1 of 2 systems down');
    expect(entry?.summary).toContain('Alpha service is not responding');
    expect(entry?.published).toBe(NOW - 400);
  });

  // A moved `updated` is news to a reader: stamping `now` would announce "all systems operational" on every poll.
  it('holds its id and its timestamp still while the state does', () => {
    const settled = view({ incidents: [incident({ end: NOW - 300 })] });
    const first = currentStatusEntry(settled);
    const later = currentStatusEntry(settled);
    expect(first?.id).toBe(later?.id);
    expect(first?.updated).toBe(NOW - 300);
    expect(first?.updated).not.toBe(NOW);
  });

  it('gives a different id once the state flips, so the change is delivered', () => {
    const calm = currentStatusEntry(view({ incidents: [incident({ end: NOW - 300 })] }));
    const broken = currentStatusEntry(
      view({
        monitors: [monitor({ status: 'down' }), monitor({ id: 'docs', name: 'Docs' })],
        incidents: [incident({ end: null, start: NOW - 100 })],
      }),
    );
    expect(calm?.id).not.toBe(broken?.id);
  });

  it('has nothing to say when the store is empty', () => {
    expect(currentStatusEntry(view({ empty: true, lastUpdate: 0 }))).toBeNull();
  });

  // The checker drops a gap 90 days after it ends, and a monitor can be added with no gap: a date in the sentence would reach back over time nobody watched, or before a monitor was checked.
  it.each([
    ['nothing is recorded but the start', {}],
    ['a gap has been dropped from the record', { since: NOW - 200 * 86_400 }],
    ['a gap is recorded', { gaps: [{ start: NOW - 90 * 86_400, end: NOW - 3600 }] }],
    ['an incident has ended', { incidents: [incident({ end: NOW - 300 })] }],
  ])('claims no stretch of time for the fleet when %s', (_label, over) => {
    expect(currentStatusEntry(view(over))?.summary).toBe('All 2 systems are responding normally.');
  });
});

describe('the document a subscriber actually receives', () => {
  // The feed was valid and completely empty, because no public incident has outlived the grace period.
  it('is never empty while the checker is running', () => {
    const xml = buildAtomFeed(feedEntries(view(), NOW), NOW);
    expect(xml.match(/<entry>/g)).toHaveLength(1);
    expect(xml).toContain('<title>All systems operational</title>');
  });

  it('puts the state above the incident that caused it', () => {
    const entries = feedEntries(
      view({
        monitors: [monitor({ status: 'down' }), monitor({ id: 'docs', name: 'Docs' })],
        incidents: [incident({ end: null, start: NOW - 600 })],
      }),
      NOW,
    );
    expect(entries).toHaveLength(2);
    expect(entries[0].title).toBe('1 of 2 systems down');
    expect(entries[1].title).toBe('Alpha service is unavailable');
  });

  it('still drops a blip too short for the checker to have raised it', () => {
    const entries = feedEntries(
      view({ incidents: [incident({ start: NOW - 60, end: NOW, durationSeconds: 60 })] }),
      NOW,
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe('All systems operational');
  });

  it('carries nothing at all when the store is empty', () => {
    expect(feedEntries(view({ empty: true, lastUpdate: 0 }), NOW)).toEqual([]);
  });
});

describe('when the checks have stopped', () => {
  const LAST_CHECK = NOW - 3 * 86_400;
  const stopped = (over: Partial<StatusView> = {}) =>
    view({ stale: true, lastUpdate: LAST_CHECK, ...over });

  it('says so, and never that all is well', () => {
    const entry = currentStatusEntry(stopped());
    expect(entry?.title).toBe('Checks have stopped');
    expect(entry?.summary).toContain(formatAbsolute(LAST_CHECK));
    expect(entry?.summary).toContain('Alpha service and Docs');
    expect(entry?.title).not.toContain('operational');
    expect(entry?.summary).not.toContain('responding normally');
  });

  // The id and dates come from the last check, which cannot move until the checker writes again: a reader is told once.
  it('holds its id and its dates still while it lasts', () => {
    const first = currentStatusEntry(stopped());
    const later = currentStatusEntry(stopped());
    expect(first).toEqual(later);
    expect(first?.published).toBe(LAST_CHECK);
    expect(first?.updated).toBe(LAST_CHECK);
  });

  it('has an id of its own, so the stop is delivered even when the state before it was unchanged', () => {
    const calm = currentStatusEntry(view({ lastUpdate: LAST_CHECK }));
    const halted = currentStatusEntry(stopped());
    expect(halted?.id).not.toBe(calm?.id);
  });

  it('puts the stop above everything older', () => {
    const entries = feedEntries(
      stopped({ incidents: [incident({ end: LAST_CHECK - 100, start: LAST_CHECK - 700 })] }),
      NOW,
    );
    expect(entries[0].title).toBe('Checks have stopped');
  });

  it('dates an incident that was open at the last check by that check, not by today', () => {
    const entries = feedEntries(
      stopped({
        monitors: [monitor({ status: 'down' }), monitor({ id: 'docs', name: 'Docs' })],
        incidents: [
          incident({ end: null, start: LAST_CHECK - 600, durationSeconds: 600 }),
        ],
      }),
      NOW,
    );
    const open = entries.find((entry) => entry.title.includes('unavailable'));
    expect(open?.title).toBe('Alpha service was unavailable at the last check');
    expect(open?.updated).toBe(LAST_CHECK);
    expect(open?.summary).toContain('when checks stopped');
  });

  it('stamps the document with the last check, which does not move', () => {
    const xml = buildAtomFeed(feedEntries(stopped(), NOW), NOW);
    expect(xml).toContain(`<updated>${new Date(LAST_CHECK * 1000).toISOString()}</updated>`);
  });

  // Nobody knows an outage went on while nobody watched, and a reader's copy must not change on every poll.
  it('says the same about an outage that was open, however long checks stay stopped', () => {
    const state = syntheticState(LAST_CHECK, {
      latency: { docs: checkedAt(LAST_CHECK) },
      incident: { docs: { start: [[LAST_CHECK - 3600]], end: [null], error: [['Timeout']] } },
    });
    const meta = { since: LAST_CHECK - 30 * 86_400, monitors: [{ id: 'docs', name: 'Docs' }], maintenances: [] };
    const at = (now: number) => feedEntries(buildView(state, meta, ['docs'], now), now);

    const soon = at(LAST_CHECK + 3600);
    expect(at(LAST_CHECK + 3 * 86_400)).toEqual(soon);
    const open = soon.find((entry) => entry.title.includes('unavailable'));
    expect(open?.summary).toBe('Docs had been unavailable for 1 hour when checks stopped. No response.');
    expect(open?.updated).toBe(LAST_CHECK);
  });
});

describe('when checking resumes after a gap', () => {
  const GAP = { start: NOW - 90 * 86_400, end: NOW - 3600 };

  // Without this, a reader who was told the checks had stopped is shown the entry they already had.
  it('is a change of state, dated from when the checks came back', () => {
    const resumed = currentStatusEntry(view({ gaps: [GAP] }));
    const before = currentStatusEntry(view());
    expect(resumed?.title).toBe('All systems operational');
    expect(resumed?.published).toBe(GAP.end);
    expect(resumed?.id).not.toBe(before?.id);
  });

  it('does not move an older gap forward of a later incident', () => {
    const entry = currentStatusEntry(
      view({ gaps: [GAP], incidents: [incident({ start: NOW - 700, end: NOW - 500 })] }),
    );
    expect(entry?.published).toBe(NOW - 500);
  });
});

describe('a monitor that has not been checked', () => {
  const pending = () =>
    view({
      monitors: [monitor(), monitor({ id: 'cloud', name: 'Marfa Cloud', status: 'unchecked' })],
    });

  it('is not announced as operational', () => {
    const entry = currentStatusEntry(pending());
    expect(entry?.title).toBe('Marfa Cloud has not been checked yet');
    expect(entry?.summary).toBe('No check has run yet for Marfa Cloud.');
  });

  it('gives way to a monitor that is down', () => {
    const entry = currentStatusEntry(
      view({
        monitors: [
          monitor({ status: 'down' }),
          monitor({ id: 'cloud', name: 'Marfa Cloud', status: 'unchecked' }),
        ],
        incidents: [incident({ end: null, start: NOW - 400 })],
      }),
    );
    expect(entry?.title).toBe('1 of 2 systems down');
  });
});
