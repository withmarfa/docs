import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { checkedAt, syntheticState } from '../lib/fixtures/synthetic';
import { STALE_AFTER_SECONDS, buildView } from '../lib/state';
import type { StatusView } from '../lib/state';
import type { PageMeta } from '../lib/types';
import { StatusHeader } from './status-header';
import { UptimeBar } from './uptime-bar';
import { GapList, IncidentTable, MonitorRow } from './status-rows';

const DAY = 86_400;
const LAST_CHECK = 1_788_652_000;
const META: PageMeta = {
  since: LAST_CHECK - 30 * DAY,
  monitors: [
    { id: 'docs', name: 'Documentation' },
    { id: 'cloud', name: 'Marfa Cloud' },
  ],
  maintenances: [],
};

function viewAt(now: number, opts: { down?: boolean; cloud?: boolean } = {}): StatusView {
  const latency: Record<string, ReturnType<typeof checkedAt>> = { docs: checkedAt(LAST_CHECK) };
  if (opts.cloud !== false) latency.cloud = checkedAt(LAST_CHECK);
  const state = syntheticState(LAST_CHECK, {
    latency,
    incident: opts.down
      ? { docs: { start: [[LAST_CHECK - 7200]], end: [null], error: [['Expected codes: 2xx, Got: 502']] } }
      : {},
  });
  return buildView(state, META, ['docs', 'cloud'], now);
}

function rows(view: StatusView) {
  return view.monitors
    .map((monitor) => renderToStaticMarkup(<MonitorRow monitor={monitor} stale={view.stale} />))
    .join('');
}

const GREEN_OR_RED_DOT_OR_TEXT = /rounded-full bg-(emerald|red)-500|text-(emerald|red)-|stroke-(emerald|red)-/;

describe('the page while checks are running', () => {
  const now = LAST_CHECK + 60;
  const view = viewAt(now, { down: true });

  it('says what each system is now, in color', () => {
    const html = rows(view);
    expect(html).toContain('Down');
    expect(html).toContain('Operational');
    expect(html).toContain('bg-red-500');
    expect(html).toContain('bg-emerald-500');
    expect(html).toContain('since 5 September 2026, 21:46 UTC');
  });

  // The incident's span can hold time nobody watched, so a length counted from its start would count it.
  it('says since when a system is down, and not for how long', () => {
    const gaps = [{ start: LAST_CHECK - 7200 + 600, end: LAST_CHECK - 300 }];
    const afterGap = buildView(
      syntheticState(LAST_CHECK, {
        latency: { docs: checkedAt(LAST_CHECK) },
        incident: { docs: { start: [[LAST_CHECK - 2 * DAY]], end: [null], error: [['Timeout']] } },
      }),
      { ...META, gaps },
      ['docs'],
      LAST_CHECK + 60,
    );
    const html = rows(afterGap);
    expect(html).toContain('since 3 September 2026, 23:46 UTC');
    expect(html).not.toMatch(/lasting|so far|2 days/);
  });

  it('puts "All systems operational" only over a fleet that is all up', () => {
    expect(renderToStaticMarkup(<StatusHeader view={view} now={now} />)).toContain('1 of 2 systems down');
    const up = renderToStaticMarkup(<StatusHeader view={viewAt(now)} now={now} />);
    expect(up).toContain('All systems operational');
    expect(up).toContain('Checked 1 minute ago');
  });
});

describe('the page once the checks have stopped', () => {
  const now = LAST_CHECK + 3 * DAY;
  const view = viewAt(now, { down: true });
  const header = renderToStaticMarkup(<StatusHeader view={view} now={now} />);
  const html = rows(view);

  it('says the checks have stopped and when the last one ran', () => {
    expect(header).toContain('Checks have stopped');
    expect(header).toContain('The last check ran 3 days ago');
    expect(header).toContain('5 September 2026, 23:46 UTC');
  });

  it('is never green or "all systems operational", and never red for what it cannot know', () => {
    expect(header).not.toMatch(/operational/i);
    expect(header).toContain('amber');
    expect(header).not.toMatch(/emerald|red-/);
  });

  it('shows no row as operational or down now, and no green or red dot', () => {
    expect(html).toContain('Down at the last check');
    expect(html).toContain('Operational at the last check');
    expect(html).not.toMatch(/>Down</);
    expect(html).not.toMatch(/>Operational</);
    expect(html).not.toMatch(GREEN_OR_RED_DOT_OR_TEXT);
  });

  it('says since when an old outage began, and not how long it has lasted', () => {
    expect(html).not.toContain('lasting');
    expect(html).toContain('since 5 September 2026, 21:46 UTC');
  });

  it('does not call an open incident ongoing', () => {
    const table = renderToStaticMarkup(
      <IncidentTable incidents={view.incidents} stale={view.stale} unwatched />,
    );
    expect(table).not.toContain('Ongoing');
    expect(table).toContain('Open at the last check');
  });

  it('does not say how long checks stopped for an outage that was open when they did', () => {
    const table = renderToStaticMarkup(
      <IncidentTable incidents={view.incidents} stale={view.stale} unwatched />,
    );
    expect(table).not.toContain('Checks stopped for');
  });

  it('is stale exactly when the guard says so', () => {
    expect(viewAt(LAST_CHECK + STALE_AFTER_SECONDS).stale).toBe(false);
    expect(viewAt(LAST_CHECK + STALE_AFTER_SECONDS + 1).stale).toBe(true);
  });
});

describe('a last check dated ahead of the clock', () => {
  const now = LAST_CHECK;
  const view = buildView(
    syntheticState(LAST_CHECK + 30 * DAY, { latency: { docs: checkedAt(LAST_CHECK), cloud: checkedAt(LAST_CHECK) } }),
    META,
    ['docs', 'cloud'],
    now,
  );
  const header = renderToStaticMarkup(<StatusHeader view={view} now={now} />);

  it('says checks have stopped, never that the last check ran just now', () => {
    expect(header).toContain('Checks have stopped');
    expect(header).toContain('has not happened yet');
    expect(header).not.toMatch(/just now|operational/i);
    expect(rows(view)).not.toMatch(GREEN_OR_RED_DOT_OR_TEXT);
  });
});

describe('an outage that began as checks stopped', () => {
  const now = LAST_CHECK + 3 * DAY;
  const view = buildView(
    syntheticState(LAST_CHECK, {
      latency: { docs: checkedAt(LAST_CHECK) },
      incident: { docs: { start: [[LAST_CHECK]], end: [null], error: [['Timeout']] } },
    }),
    META,
    ['docs'],
    now,
  );

  it('is not a day with no incidents on the bar', () => {
    const [monitor] = view.monitors;
    const html = renderToStaticMarkup(
      <UptimeBar days={monitor.days} uptime={monitor.uptime} observedDays={monitor.observedDays} />,
    );
    expect(html).toContain('5 September 2026: an incident began, and checks stopped for 13 minutes');
    expect(html).not.toContain('5 September 2026: no incidents');
  });

  it('is not "1 seconds" in the table once checks return', () => {
    const [incident] = view.incidents;
    const html = renderToStaticMarkup(
      <IncidentTable
        incidents={[{ ...incident, end: now, gapSeconds: 3 * DAY }]}
        stale={false}
        unwatched
      />,
    );
    expect(html).not.toContain('1 seconds');
    expect(html).toContain('Not known');
    expect(html).toContain('Checks stopped for 3 days of this');
  });
});

describe('a system that has not been checked', () => {
  const now = LAST_CHECK + 60;
  const view = viewAt(now, { cloud: false });

  it('is neither operational nor down', () => {
    const html = rows(view);
    expect(html).toContain('Not checked yet');
    expect(html).toContain('its status is not known');
    expect(html).not.toMatch(/>Down</);
  });

  it('keeps the header from saying all systems are operational', () => {
    const header = renderToStaticMarkup(<StatusHeader view={view} now={now} />);
    expect(header).toContain('Marfa Cloud has not been checked yet');
    expect(header).not.toMatch(/operational/i);
    expect(header).not.toMatch(GREEN_OR_RED_DOT_OR_TEXT);
  });

  it('has a bar with no green in it', () => {
    const cloud = renderToStaticMarkup(
      <MonitorRow monitor={view.monitors[1]} stale={false} />,
    );
    expect(cloud).not.toContain('bg-emerald-500');
    expect(cloud).toContain('no checks in 90 days');
  });
});

describe('what the history says about times nobody was checking', () => {
  it('notes that an empty list is not proof when checks had stopped', () => {
    const html = renderToStaticMarkup(<IncidentTable incidents={[]} stale={false} unwatched />);
    expect(html).toContain('but checks had stopped for part of that time');
    expect(renderToStaticMarkup(<IncidentTable incidents={[]} stale={false} unwatched={false} />)).toBe(
      '<p class="mt-4 text-sm text-fd-muted-foreground">No incidents recorded in the last 90 days.</p>',
    );
  });

  it('says how long checks stopped for an incident that spans a gap', () => {
    const html = renderToStaticMarkup(
      <IncidentTable
        incidents={[
          {
            monitorId: 'docs',
            monitorName: 'Documentation',
            start: LAST_CHECK - 20 * DAY,
            end: LAST_CHECK,
            error: 'Timeout',
            durationSeconds: 3600,
            gapSeconds: 19 * DAY,
          },
        ]}
        stale={false}
        unwatched
      />,
    );
    expect(html).toContain('1 hour');
    expect(html).toContain('Checks stopped for 19 days of this');
  });

  it('lists each gap, and nothing when there are none', () => {
    expect(renderToStaticMarkup(<GapList gaps={[]} />)).toBe('');
    const html = renderToStaticMarkup(
      <GapList gaps={[{ start: 1_789_733_719, end: 1_798_161_698 }]} />,
    );
    expect(html).toContain('When checks stopped');
    expect(html).toContain('18 September 2026, 12:15 UTC to 25 December 2026, 01:21 UTC');
    expect(html).toContain('(97 days 13 hours)');
  });
});
