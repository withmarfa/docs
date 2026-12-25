import { describe, expect, it } from 'vitest';
import freshnessScript from '../../../.github/scripts/check-store-freshness.sh?raw';
import capturedState from './fixtures/captured-state.json';
import {
  HISTORY_WINDOW_SECONDS,
  PUBLIC_MONITORS,
  STALE_AFTER_SECONDS,
  UPTIME_BAR_DAYS,
  WRITE_INTERVAL_SECONDS,
  buildView,
  incidentDuration,
  isStale,
  lastLatency,
  latencyCount,
  latencySeries,
  parseMeta,
  parseState,
} from './state';
import { checkedAt, packLatency, syntheticState as baseState } from './fixtures/synthetic';
import type { CompactedState, PageMeta } from './types';

const CAPTURED = JSON.stringify(capturedState);
const CAPTURED_AT = 1788651670;

const FULLY_OBSERVED = CAPTURED_AT - 90 * 24 * 60 * 60;

// The captured store still holds retired monitors: the page must leave them out by its own list.
const META: PageMeta = {
  title: 'Marfa Status',
  since: FULLY_OBSERVED,
  monitors: [
    { id: 'api', name: 'API', statusPageLink: 'https://api.marfa.so/health' },
    { id: 'api-files', name: 'File storage' },
    { id: 'docs', name: 'Documentation' },
  ],
  maintenances: [],
};

function syntheticState(over: Partial<CompactedState> = {}): CompactedState {
  return baseState(CAPTURED_AT, over);
}

describe('parsing what the checker wrote', () => {
  it('decodes a captured real blob', () => {
    const state = parseState(CAPTURED);
    expect(state.lastUpdate).toBe(CAPTURED_AT);
    expect(Object.keys(state.incident).sort()).toEqual([
      'api',
      'api-files',
      'docs',
      'staging',
      'staging-files',
    ]);
  });

  it('reads the packed latency series back, twelve hours of it', () => {
    const state = parseState(CAPTURED);
    expect(latencyCount(state, 'api')).toBe(242);

    const series = latencySeries(state, 'api');
    expect(series).toHaveLength(242);
    const span = series[series.length - 1].time - series[0].time;
    expect(span).toBeGreaterThan(11 * 60 * 60);
    expect(span).toBeLessThanOrEqual(12 * 60 * 60);
    expect(series.every((s) => s.ping >= 0 && s.ping < 65536)).toBe(true);
    expect(series.every((s) => s.loc.length > 0)).toBe(true);
  });

  it('agrees with the indexed accessor on the last sample', () => {
    const state = parseState(CAPTURED);
    const series = latencySeries(state, 'docs');
    expect(lastLatency(state, 'docs')).toEqual(series[series.length - 1]);
  });

  it.each([
    ['nothing stored', null],
    ['not JSON', '{{'],
    ['JSON of the wrong shape', '{"lastUpdate":7}'],
  ])('never throws on %s', (_label, raw) => {
    expect(() => parseState(raw)).not.toThrow();
  });

  // `parseState` would otherwise hand a string, a negative or a null on as a last check: `isStale` is false for each, and the page reads "Checked NaN days ago".
  it.each([
    ['a string', '"abc"'],
    ['a numeral in a string', '"1788651670"'],
    ['negative', '-5'],
    ['zero', '0'],
    ['null', 'null'],
    ['an object', '{}'],
    ['a boolean', 'true'],
  ])('reads a last update that is %s as no check recorded', (_label, value) => {
    const state = parseState(`{"lastUpdate":${value},"incident":{},"latency":{}}`);
    expect(state.lastUpdate).toBe(0);
    expect(buildView(state, null, PUBLIC_MONITORS, CAPTURED_AT).empty).toBe(true);
  });

  it('reports an unusable store as empty rather than as healthy', () => {
    expect(parseState(null).lastUpdate).toBe(0);
    expect(buildView(parseState(null), null, PUBLIC_MONITORS, CAPTURED_AT).empty).toBe(true);
  });

  it('refuses metadata that carries no monitors', () => {
    expect(parseMeta(null)).toBeNull();
    expect(parseMeta('{}')).toBeNull();
    expect(parseMeta(JSON.stringify(META))?.monitors).toHaveLength(3);
  });

  it.each([
    ['a string', '"2026-01-01"'],
    ['zero', '0'],
    ['null', 'null'],
    ['missing', undefined],
  ])('drops a monitor observation start that is %s', (_label, raw) => {
    const monitor = raw === undefined ? '{"id":"api","name":"API"}' : `{"id":"api","name":"API","since":${raw}}`;
    const meta = parseMeta(`{"monitors":[${monitor}],"since":1}`);
    expect(meta?.monitors[0].since).toBeUndefined();
  });

  it('keeps a usable monitor observation start', () => {
    const meta = parseMeta('{"monitors":[{"id":"api","name":"API","since":1788000000}],"since":1}');
    expect(meta?.monitors[0].since).toBe(1788000000);
  });
});

// The failure to stop: a monitor added later inherits the deployment-wide start and gets ninety days of green.
describe('when each monitor started being watched', () => {
  const DAY = 24 * 60 * 60;

  function viewFor(since: number | undefined) {
    return buildView(
      syntheticState(),
      {
        ...META,
        monitors: META.monitors.map((monitor) =>
          monitor.id === 'api' ? { ...monitor, since } : monitor,
        ),
      },
      ['api'],
      CAPTURED_AT,
    );
  }

  it('uses the monitor\'s own start over the deployment\'s', () => {
    const view = viewFor(CAPTURED_AT - 3 * DAY);
    expect(view.monitors[0].observedDays).toBe(3);
    expect(view.monitors[0].days.filter((day) => day.status === 'unknown')).toHaveLength(
      UPTIME_BAR_DAYS - 4,
    );
  });

  it('falls back to the deployment for a monitor that carries none', () => {
    expect(viewFor(undefined).monitors[0].observedDays).toBe(UPTIME_BAR_DAYS);
  });

  // Grey is the honest answer for a monitor added an hour ago, not 100%.
  it('greys out a monitor added minutes ago rather than claiming uptime', () => {
    const view = viewFor(CAPTURED_AT - 600);
    expect(view.monitors[0].days.filter((day) => day.status === 'up')).toHaveLength(1);
    expect(view.monitors[0].uptime).toBe(1);
    expect(view.monitors[0].observedDays).toBe(1);
  });

  // The document-level value is about the store, and the feed dates "nothing has ever gone wrong" from it: one monitor's start must not move it.
  it('leaves the view\'s own start as the deployment\'s', () => {
    expect(viewFor(CAPTURED_AT - 3 * DAY).since).toBe(META.since);
  });
});

describe('what counts as down', () => {
  it('treats an unclosed incident as the current outage', () => {
    const state = syntheticState({
      incident: {
        api: {
          start: [[CAPTURED_AT - HISTORY_WINDOW_SECONDS], [CAPTURED_AT - 300]],
          end: [CAPTURED_AT - HISTORY_WINDOW_SECONDS, null],
          error: [['dummy'], ['Expected codes: 2xx, Got: 502']],
        },
      },
    });
    const view = buildView(state, META, ['api'], CAPTURED_AT);
    expect(view.monitors[0].status).toBe('down');
    expect(view.monitors[0].downSince).toBe(CAPTURED_AT - 300);
    expect(view.monitors[0].error).toBe('Expected codes: 2xx, Got: 502');
    expect(view.allUp).toBe(false);
    expect(view.downCount).toBe(1);
  });

  // The checker re-seeds this placeholder on every tick, so it cannot be tolerated as a one-off.
  it('keeps the re-seeded placeholder out of the history without reading it as an outage', () => {
    const state = syntheticState({
      incident: {
        api: {
          start: [[CAPTURED_AT - HISTORY_WINDOW_SECONDS]],
          end: [CAPTURED_AT - HISTORY_WINDOW_SECONDS],
          error: [['dummy']],
        },
      },
    });
    const view = buildView(state, META, ['api'], CAPTURED_AT);
    expect(view.incidents).toEqual([]);
    expect(view.monitors[0].status).toBe('up');
    expect(view.monitors[0].uptime).toBe(1);
  });

  it('gives no uptime figure at all when the store cannot say when it started', () => {
    const view = buildView(syntheticState(), { ...META, since: undefined }, ['api'], CAPTURED_AT);
    expect(view.monitors[0].uptime).toBeNull();
    expect(view.monitors[0].observedDays).toBe(0);
  });

  it('dates a multi-start incident from its first start and reports its last error', () => {
    const incident = {
      start: [CAPTURED_AT - 600, CAPTURED_AT - 300],
      end: null,
      error: ['Expected codes: 2xx, Got: 502', 'Timeout'],
    };
    expect(incidentDuration(incident, CAPTURED_AT)).toBe(600);

    const state = syntheticState({
      incident: {
        api: { start: [incident.start], end: [null], error: [incident.error] },
      },
    });
    const view = buildView(state, META, ['api'], CAPTURED_AT);
    expect(view.monitors[0].downSince).toBe(CAPTURED_AT - 600);
    expect(view.monitors[0].error).toBe('Timeout');
    expect(view.incidents[0].durationSeconds).toBe(600);
  });

  it('counts a monitor with one sample as checked, and reads that sample', () => {
    const state = syntheticState({ latency: { api: checkedAt(CAPTURED_AT) } });
    expect(latencyCount(state, 'api')).toBe(1);

    const view = buildView(state, META, ['api'], CAPTURED_AT);
    expect(view.monitors[0].latencyMs).toBe(40);
    expect(view.monitors[0].status).toBe('up');
  });

  it('falls back to the id when the metadata does not name a monitor', () => {
    const view = buildView(syntheticState(), META, ['newly-added'], CAPTURED_AT);
    expect(view.monitors[0].name).toBe('newly-added');
  });
});

describe('uptime over the window that was watched', () => {
  it('subtracts a closed outage from the window', () => {
    const oneHour = 60 * 60;
    const state = syntheticState({
      incident: {
        api: {
          start: [[CAPTURED_AT - 2 * oneHour]],
          end: [CAPTURED_AT - oneHour],
          error: [['Expected codes: 2xx, Got: 502']],
        },
      },
    });
    const view = buildView(state, META, ['api'], CAPTURED_AT);
    expect(view.monitors[0].uptime).toBeCloseTo(1 - oneHour / HISTORY_WINDOW_SECONDS, 10);
  });

  it('counts an open outage up to now', () => {
    const state = syntheticState({
      incident: {
        api: {
          start: [[CAPTURED_AT - 3600]],
          end: [null],
          error: [['down']],
        },
      },
    });
    const view = buildView(state, META, ['api'], CAPTURED_AT);
    expect(view.monitors[0].uptime).toBeCloseTo(1 - 3600 / HISTORY_WINDOW_SECONDS, 10);
  });

  it('clips an outage that began before the window opened', () => {
    const state = syntheticState({
      incident: {
        api: {
          start: [[CAPTURED_AT - HISTORY_WINDOW_SECONDS * 2]],
          end: [CAPTURED_AT - HISTORY_WINDOW_SECONDS + 3600],
          error: [['down']],
        },
      },
    });
    const view = buildView(state, META, ['api'], CAPTURED_AT);
    expect(view.monitors[0].uptime).toBeCloseTo(1 - 3600 / HISTORY_WINDOW_SECONDS, 10);
  });

  it('divides by the observed window, not the retention window', () => {
    const week = 7 * 24 * 60 * 60;
    const state = syntheticState({
      incident: {
        api: {
          start: [[CAPTURED_AT - 3600]],
          end: [CAPTURED_AT],
          error: [['down']],
        },
      },
    });
    const view = buildView(state, { ...META, since: CAPTURED_AT - week }, ['api'], CAPTURED_AT);
    expect(view.monitors[0].uptime).toBeCloseTo(1 - 3600 / week, 10);
    expect(view.monitors[0].observedDays).toBe(7);
  });

  it('never claims more observed days than the bar can show', () => {
    const view = buildView(
      syntheticState(),
      { ...META, since: CAPTURED_AT - 400 * 24 * 60 * 60 },
      ['api'],
      CAPTURED_AT,
    );
    expect(view.monitors[0].observedDays).toBe(UPTIME_BAR_DAYS);
  });
});

describe('the uptime bar', () => {
  const DAY = 24 * 60 * 60;
  // Midday, so a day boundary is never the same instant as `now`.
  const NOON = Math.floor(CAPTURED_AT / DAY) * DAY + 12 * 3600;

  function withIncident(over: Partial<{ start: number; end: number | null }> = {}) {
    const start = over.start ?? NOON - 3600;
    const end = over.end === undefined ? NOON - 1800 : over.end;
    return syntheticState({
      incident: {
        api: { start: [[start]], end: [end], error: [['down']] },
      },
    });
  }

  function cells(state: CompactedState, since: number | undefined) {
    return buildView(state, { ...META, since }, ['api'], NOON).monitors[0].days;
  }

  it('draws one cell per retained day, oldest first', () => {
    const days = cells(syntheticState(), NOON - 400 * DAY);
    expect(days).toHaveLength(UPTIME_BAR_DAYS);
    expect(days[days.length - 1].start).toBeGreaterThan(days[0].start);
    expect(days[days.length - 1].start).toBe(Math.floor(NOON / DAY) * DAY);
  });

  it('greys out every day before the checker was watching', () => {
    const since = NOON - 3 * DAY;
    const days = cells(syntheticState(), since);
    const unknown = days.filter((d) => d.status === 'unknown');
    expect(days.length - unknown.length).toBe(4);
    expect(days.slice(0, unknown.length).every((d) => d.status === 'unknown')).toBe(true);
  });

  it('greys out everything when the store cannot say when it started', () => {
    expect(cells(syntheticState(), undefined).every((d) => d.status === 'unknown')).toBe(true);
  });

  it('marks a day with no incident as up', () => {
    const days = cells(syntheticState(), NOON - 10 * DAY);
    expect(days[days.length - 1].status).toBe('up');
    expect(days[days.length - 1].downSeconds).toBe(0);
  });

  it('marks a brief outage as degraded rather than out', () => {
    const days = cells(withIncident(), NOON - 10 * DAY);
    const today = days[days.length - 1];
    expect(today.status).toBe('partial');
    expect(today.downSeconds).toBe(1800);
  });

  it('marks a day mostly spent down as down', () => {
    const days = cells(
      withIncident({ start: NOON - 11 * 3600, end: NOON - 3600 }),
      NOON - 10 * DAY,
    );
    expect(days[days.length - 1].status).toBe('down');
  });

  it('measures an open incident up to now, not to the end of the day', () => {
    const days = cells(withIncident({ start: NOON - 1800, end: null }), NOON - 10 * DAY);
    const today = days[days.length - 1];
    expect(today.downSeconds).toBe(1800);
    expect(today.observedSeconds).toBe(12 * 3600);
  });

  // The first observed day is partial: its denominator starts at `since`, or a short outage reads as a long one.
  it('counts the first observed day only from the moment watching began', () => {
    const since = NOON - 6 * 3600;
    const days = cells(syntheticState(), since);
    expect(days[days.length - 1].observedSeconds).toBe(6 * 3600);
  });

  it('confines an outage to the days it actually spans', () => {
    const days = cells(
      withIncident({ start: NOON - 30 * DAY, end: NOON - 30 * DAY + 600 }),
      NOON - 60 * DAY,
    );
    const affected = days.filter((d) => d.downSeconds > 0);
    expect(affected).toHaveLength(1);
    expect(affected[0].status).toBe('partial');
  });
});

// The captured store predates Marfa Cloud: this is the same store once its first check has run.
function capturedWithCloud(): CompactedState {
  const state = parseState(CAPTURED);
  state.latency.cloud = checkedAt(CAPTURED_AT);
  return state;
}

const PUBLIC_META: PageMeta = {
  ...META,
  monitors: [...META.monitors, { id: 'cloud', name: 'Marfa Cloud' }],
};

describe('the public set', () => {
  it('renders the documentation and Marfa Cloud', () => {
    expect([...PUBLIC_MONITORS]).toEqual(['docs', 'cloud']);
  });

  it('reports on the rendered monitors rather than on everything the store holds', () => {
    // A retired monitor still down must not raise the banner: the store's overall counts span every monitor it holds.
    const state = capturedWithCloud();
    state.incident.api.end[state.incident.api.end.length - 1] = null;
    state.overallDown = 1;
    state.overallUp = 4;

    const view = buildView(state, PUBLIC_META, PUBLIC_MONITORS, CAPTURED_AT);
    expect(view.monitors.map((m) => m.id)).toEqual(['docs', 'cloud']);
    expect(view.incidents.every((incident) => incident.monitorId === 'docs')).toBe(true);
    expect(view.allUp).toBe(true);
    expect(view.downCount).toBe(0);
  });

  it('draws no group heading for a group whose monitors are not rendered', () => {
    const meta: PageMeta = {
      ...PUBLIC_META,
      group: { Retired: ['api', 'api-files'], Documentation: ['docs'], 'Marfa Cloud': ['cloud'] },
    };
    const view = buildView(capturedWithCloud(), meta, PUBLIC_MONITORS, CAPTURED_AT);
    expect(view.groups.map((group) => group.label)).toEqual(['Documentation', 'Marfa Cloud']);
  });

  it('builds the fixture into named, healthy rows', () => {
    const view = buildView(capturedWithCloud(), PUBLIC_META, PUBLIC_MONITORS, CAPTURED_AT);
    expect(view.monitors.map((m) => m.name)).toEqual(['Documentation', 'Marfa Cloud']);
    expect(view.allUp).toBe(true);
    expect(view.lastUpdate).toBe(CAPTURED_AT);
    expect(view.empty).toBe(false);
    expect(view.monitors.every((m) => m.latencyMs !== null)).toBe(true);
  });

  it('packs and unpacks a latency series symmetrically', () => {
    const samples = [
      { time: CAPTURED_AT - 360, ping: 41, loc: 'LHR' },
      { time: CAPTURED_AT - 180, ping: 39, loc: 'LHR' },
      { time: CAPTURED_AT, ping: 1200, loc: 'CDG' },
    ];
    const state = syntheticState({ latency: { api: packLatency(samples) } });
    expect(latencySeries(state, 'api')).toEqual(samples);
  });
});

// A monitor the store has no check for is not up: it is not known, and it must not turn the page green.
describe('a monitor with no check yet', () => {
  const view = buildView(parseState(CAPTURED), PUBLIC_META, PUBLIC_MONITORS, CAPTURED_AT);
  const cloud = view.monitors.find((monitor) => monitor.id === 'cloud');

  it('is unchecked, not operational', () => {
    expect(cloud?.status).toBe('unchecked');
    expect(view.uncheckedCount).toBe(1);
  });

  it('stops the page claiming all systems are operational', () => {
    expect(view.downCount).toBe(0);
    expect(view.allUp).toBe(false);
  });

  it('paints no day green and gives no uptime, however far back its label says it began', () => {
    expect(cloud?.days.every((day) => day.status === 'unknown')).toBe(true);
    expect(cloud?.uptime).toBeNull();
    expect(cloud?.observedDays).toBe(0);
  });

  it('is unchecked when the store has no label for it either', () => {
    const unlabeled = buildView(parseState(CAPTURED), META, PUBLIC_MONITORS, CAPTURED_AT);
    const row = unlabeled.monitors.find((monitor) => monitor.id === 'cloud');
    expect(row?.status).toBe('unchecked');
    expect(row?.name).toBe('Marfa Cloud');
  });

  it('is checked once a sample exists', () => {
    const checked = buildView(capturedWithCloud(), PUBLIC_META, PUBLIC_MONITORS, CAPTURED_AT);
    expect(checked.monitors.find((m) => m.id === 'cloud')?.status).toBe('up');
    expect(checked.uncheckedCount).toBe(0);
  });

  it('is checked by an open incident even with no samples', () => {
    const state = syntheticState({
      latency: {},
      incident: {
        api: { start: [[CAPTURED_AT - 300]], end: [null], error: [['Timeout']] },
      },
    });
    expect(buildView(state, META, ['api'], CAPTURED_AT).monitors[0].status).toBe('down');
  });

  it('is not made checked by the placeholder incident alone', () => {
    const state = syntheticState({
      latency: {},
      incident: {
        api: {
          start: [[CAPTURED_AT - HISTORY_WINDOW_SECONDS]],
          end: [CAPTURED_AT - HISTORY_WINDOW_SECONDS],
          error: [['dummy']],
        },
      },
    });
    expect(buildView(state, META, ['api'], CAPTURED_AT).monitors[0].status).toBe('unchecked');
  });
});

describe('when the checks have stopped', () => {
  const DAY = 24 * 60 * 60;

  it.each([
    [0, false],
    [STALE_AFTER_SECONDS, false],
    [STALE_AFTER_SECONDS + 1, true],
    [3 * DAY, true],
    [-5, false],
    [-WRITE_INTERVAL_SECONDS, false],
    [-WRITE_INTERVAL_SECONDS - 1, true],
    [-30 * DAY, true],
  ])('an age of %i seconds is stale: %s', (age, stale) => {
    expect(isStale(CAPTURED_AT - age, CAPTURED_AT)).toBe(stale);
  });

  // The freshness guard calls a stamp more than one write interval ahead "ahead-of-clock": a broken clock is not a fresh check.
  it.each([
    { label: 'a few seconds ahead', ahead: 5, stale: false },
    { label: 'a month ahead', ahead: 30 * DAY, stale: true },
    { label: 'in milliseconds', ahead: CAPTURED_AT * 1000, stale: true },
  ])('a last update $label is stale: $stale, and all up only if not', ({ ahead, stale }) => {
    const state = capturedWithCloud();
    state.lastUpdate = CAPTURED_AT + ahead;
    const view = buildView(state, PUBLIC_META, PUBLIC_MONITORS, CAPTURED_AT);
    expect(view.stale).toBe(stale);
    expect(view.allUp).toBe(!stale);
  });

  it('never calls an empty store stale, which has its own page', () => {
    expect(isStale(0, CAPTURED_AT)).toBe(false);
  });

  // The same figure the publish workflow's freshness guard uses: a page and a workflow that disagree would call one store fresh and stale.
  it('uses the freshness guard\'s figure', () => {
    const interval = Number(/STORE_WRITE_INTERVAL_SECONDS:-(\d+)/.exec(freshnessScript)?.[1]);
    const intervals = Number(
      /STORE_MAX_AGE_SECONDS=\$\(\(STORE_WRITE_INTERVAL_SECONDS \* (\d+)\)\)/.exec(freshnessScript)?.[1],
    );
    expect(WRITE_INTERVAL_SECONDS).toBe(interval);
    expect(STALE_AFTER_SECONDS).toBe(interval * intervals);
  });

  const lastCheck = CAPTURED_AT;
  const later = lastCheck + 2 * DAY;
  const stopped = () => buildView(capturedWithCloud(), PUBLIC_META, PUBLIC_MONITORS, later);

  it('is stale, and not all up, though no monitor is down', () => {
    const view = stopped();
    expect(view.stale).toBe(true);
    expect(view.downCount).toBe(0);
    expect(view.allUp).toBe(false);
  });

  it('is not stale at the write the page was captured at', () => {
    const view = buildView(capturedWithCloud(), PUBLIC_META, PUBLIC_MONITORS, lastCheck + 60);
    expect(view.stale).toBe(false);
    expect(view.allUp).toBe(true);
  });

  it('keeps each monitor\'s last known status', () => {
    const state = capturedWithCloud();
    state.incident.docs = {
      start: [[lastCheck - 600]],
      end: [null],
      error: [['Expected codes: 2xx, Got: 502']],
    };
    const view = buildView(state, PUBLIC_META, PUBLIC_MONITORS, later);
    expect(view.monitors.map((m) => m.status)).toEqual(['down', 'up']);
    expect(view.monitors[0].downSince).toBe(lastCheck - 600);
  });

  it('counts the time since the last check as unwatched, not as up', () => {
    const days = stopped().monitors[0].days;
    const today = days[days.length - 1];
    const yesterday = days[days.length - 2];
    expect(today.start).toBe(Math.floor(later / DAY) * DAY);
    // The two days after the last check are wholly unwatched.
    expect(today.status).toBe('unknown');
    expect(yesterday.status).toBe('unknown');
    expect(days[days.length - 3].status).not.toBe('unknown');
  });

  it('leaves the stopped time out of uptime and observed days', () => {
    const live = buildView(capturedWithCloud(), PUBLIC_META, PUBLIC_MONITORS, lastCheck);
    const view = stopped();
    expect(view.monitors[0].uptime).toBe(1);
    // The window slides forward two days, but the two days were not watched.
    expect(view.monitors[0].observedDays).toBe(live.monitors[0].observedDays - 2);
  });

  it('does not let an outage that was open grow while nobody watches', () => {
    const state = capturedWithCloud();
    state.incident.docs = { start: [[lastCheck - 3600]], end: [null], error: [['Timeout']] };
    const view = buildView(state, PUBLIC_META, ['docs'], later);
    expect(view.incidents[0].durationSeconds).toBe(3600);
  });

  // Nobody knows the outage went on while nobody watched, so "stopped for 2 days of this" would say it did.
  it('does not say checks stopped for any of an outage that was open when they did', () => {
    const state = capturedWithCloud();
    state.incident.docs = { start: [[lastCheck - 3600]], end: [null], error: [['Timeout']] };
    const view = buildView(state, PUBLIC_META, ['docs'], later);
    expect(view.incidents[0].gapSeconds).toBe(0);
  });
});

describe('time when nothing was checking', () => {
  const DAY = 24 * 60 * 60;
  // Midday, so no day boundary is the same instant as `now`.
  const NOON = Math.floor(CAPTURED_AT / DAY) * DAY + 12 * 3600;
  const TODAY = Math.floor(NOON / DAY) * DAY;

  function view(gaps: { start: number; end: number }[], over: Partial<CompactedState> = {}) {
    return buildView(
      baseState(NOON, over),
      { ...META, since: NOON - 40 * DAY, gaps },
      ['api'],
      NOON,
    ).monitors[0];
  }

  function cell(monitor: ReturnType<typeof view>, daysAgo: number) {
    return monitor.days[monitor.days.length - 1 - daysAgo];
  }

  it('makes a day wholly inside a gap unknown', () => {
    const monitor = view([{ start: TODAY - 12 * DAY - 3600, end: TODAY - 9 * DAY + 3600 }]);
    for (const daysAgo of [10, 11]) {
      const day = cell(monitor, daysAgo);
      expect(day.status).toBe('unknown');
      expect(day.gapSeconds).toBe(DAY);
    }
  });

  it('counts only the watched time of a day that is partly inside one', () => {
    const monitor = view([{ start: TODAY - 5 * DAY + 6 * 3600, end: TODAY - 4 * DAY }]);
    const day = cell(monitor, 5);
    expect(day.status).toBe('up');
    expect(day.observedSeconds).toBe(6 * 3600);
    expect(day.gapSeconds).toBe(18 * 3600);
  });

  it('counts downtime inside a gap for nothing', () => {
    const state: Partial<CompactedState> = {
      incident: {
        api: {
          start: [[TODAY - 5 * DAY + 3600]],
          end: [TODAY - 5 * DAY + 5 * 3600],
          error: [['down']],
        },
      },
    };
    const inside = view([{ start: TODAY - 5 * DAY, end: TODAY - 4 * DAY }], state);
    expect(cell(inside, 5).status).toBe('unknown');
    expect(inside.uptime).toBe(1);

    const half = view([{ start: TODAY - 5 * DAY, end: TODAY - 5 * DAY + 3 * 3600 }], state);
    expect(cell(half, 5).downSeconds).toBe(2 * 3600);
  });

  it('leaves gaps out of the uptime denominator', () => {
    const state: Partial<CompactedState> = {
      incident: {
        api: { start: [[NOON - 3600]], end: [NOON], error: [['down']] },
      },
    };
    const withGap = view([{ start: TODAY - 30 * DAY, end: TODAY - 10 * DAY }], state);
    const without = view([], state);
    expect(without.uptime).toBeCloseTo(1 - 3600 / (40 * DAY), 10);
    expect(withGap.uptime).toBeCloseTo(1 - 3600 / (20 * DAY), 10);
  });

  it('leaves gaps out of the observed days', () => {
    expect(view([]).observedDays).toBe(40);
    expect(view([{ start: TODAY - 30 * DAY, end: TODAY - 10 * DAY }]).observedDays).toBe(20);
  });

  it('gives no uptime when every watched second is inside a gap', () => {
    const monitor = view([{ start: NOON - 41 * DAY, end: NOON + DAY }]);
    expect(monitor.uptime).toBeNull();
    expect(monitor.observedDays).toBe(0);
    expect(monitor.days.every((day) => day.status === 'unknown')).toBe(true);
  });

  it('counts overlapping gaps once', () => {
    const one = view([{ start: TODAY - 30 * DAY, end: TODAY - 10 * DAY }]);
    const overlapping = view([
      { start: TODAY - 20 * DAY, end: TODAY - 10 * DAY },
      { start: TODAY - 30 * DAY, end: TODAY - 15 * DAY },
    ]);
    expect(overlapping.observedDays).toBe(one.observedDays);
    expect(overlapping.uptime).toBe(one.uptime);
  });

  // The checker closes an incident that was open when it stopped at its first check afterwards.
  it('reports an incident that spans a gap for the time it was watched', () => {
    const state = baseState(NOON, {
      incident: {
        api: {
          start: [[TODAY - 20 * DAY]],
          end: [TODAY - 5 * DAY],
          error: [['Timeout']],
        },
      },
    });
    const gaps = [{ start: TODAY - 19 * DAY, end: TODAY - 6 * DAY - 3600 }];
    const result = buildView(state, { ...META, gaps }, ['api'], NOON);
    expect(result.incidents).toHaveLength(1);
    expect(result.incidents[0].start).toBe(TODAY - 20 * DAY);
    expect(result.incidents[0].end).toBe(TODAY - 5 * DAY);
    expect(result.incidents[0].gapSeconds).toBe(13 * DAY - 3600);
    expect(result.incidents[0].durationSeconds).toBe(15 * DAY - (13 * DAY - 3600));
  });

  // The checker writes at once when a status changes, so it can stop on the tick an outage begins: the incident then has no second of watched time.
  describe('an outage that began on the tick checking stopped', () => {
    const BEGAN = TODAY - 5 * DAY + 12 * 3600;
    const incident = (end: number | null) => ({
      api: { start: [[BEGAN]], end: [end], error: [['Timeout']] },
    });

    it.each([
      ['while checks are still stopped', null, [], NOON + 2 * DAY],
      ['after checks return', TODAY - 2 * DAY, [{ start: BEGAN, end: TODAY - 2 * DAY }], NOON],
    ])('does not paint its day green %s', (_label, end, gaps, now) => {
      const monitor = buildView(
        baseState(end === null ? BEGAN : NOON, { incident: incident(end) }),
        { ...META, since: NOON - 40 * DAY, gaps },
        ['api'],
        now,
      ).monitors[0];
      const day = monitor.days.find((cell) => cell.start === TODAY - 5 * DAY);
      expect(day?.status).toBe('partial');
      expect(day?.downSeconds).toBe(0);
    });

    it('leaves a day it did not begin on grey inside the gap', () => {
      const monitor = view([{ start: BEGAN, end: TODAY - 2 * DAY }], { incident: incident(TODAY - 2 * DAY) });
      expect(cell(monitor, 4).status).toBe('unknown');
      expect(cell(monitor, 3).status).toBe('unknown');
    });
  });

  it('keeps the gaps the checker reported, for the page to list', () => {
    const gaps = [{ start: 1000, end: 2000 }];
    expect(buildView(baseState(NOON), { ...META, gaps }, ['api'], NOON).gaps).toEqual(gaps);
  });
});

describe('the gaps the checker writes', () => {
  const parse = (gaps: unknown) =>
    parseMeta(JSON.stringify({ monitors: [], maintenances: [], gaps }))?.gaps;

  it('reads a list of start and end times, oldest first', () => {
    expect(parse([{ start: 1_789_733_719, end: 1_798_161_698 }])).toEqual([
      { start: 1_789_733_719, end: 1_798_161_698 },
    ]);
  });

  it('reads no gaps from a store that does not write them', () => {
    expect(parseMeta('{"monitors":[]}')?.gaps).toEqual([]);
  });

  it.each([
    ['a string', '"never"'],
    ['an object', '{"start":1,"end":2}'],
    ['null', 'null'],
    ['a number', '7'],
  ])('ignores a gaps value that is %s, without breaking the page', (_label, raw) => {
    const meta = parseMeta(`{"monitors":[{"id":"api","name":"API"}],"gaps":${raw}}`);
    expect(meta?.gaps).toEqual([]);
    expect(meta?.monitors).toHaveLength(1);
  });

  it('keeps the good entries of a list that holds bad ones', () => {
    expect(
      parse([
        { start: 10, end: 20 },
        { start: 'x', end: 5 },
        { start: 30 },
        null,
        7,
        { start: 40, end: 40 },
        { start: 50, end: 45 },
        { start: -5, end: 3 },
        { start: 60, end: 70 },
      ]),
    ).toEqual([
      { start: 10, end: 20 },
      { start: 60, end: 70 },
    ]);
  });

  it('builds a page from a malformed value as though there were no gaps', () => {
    const meta = parseMeta('{"monitors":[{"id":"api","name":"API"}],"since":1,"gaps":"nope"}');
    expect(() => buildView(syntheticState(), meta, ['api'], CAPTURED_AT)).not.toThrow();
  });
});
