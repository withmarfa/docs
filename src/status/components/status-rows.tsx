import type { Incident, MonitorView } from '../lib/state';
import type { Gap } from '../lib/types';
import { formatAbsolute, formatDuration } from '../lib/format';
import { describeCause, groupIncidents } from '../lib/events';
import { LatencyChart } from './latency-chart';
import { UptimeBar } from './uptime-bar';

// Only a status that is known now is green or red; anything else is not a claim about the present.
export type DotTone = 'up' | 'down' | 'stopped' | 'neutral';

const DOT: Record<DotTone, string> = {
  up: 'bg-emerald-500',
  down: 'bg-red-500',
  stopped: 'bg-amber-500',
  neutral: 'bg-zinc-400 dark:bg-zinc-500',
};

export function StatusDot({ tone }: { tone: DotTone }) {
  return <span className={`inline-flex size-2.5 shrink-0 rounded-full ${DOT[tone]}`} aria-hidden />;
}

const MUTED = 'text-fd-muted-foreground';

// `stale` is the checker having stopped: a status is then what the last check found, never the present.
function rowStatus(
  monitor: MonitorView,
  stale: boolean,
): { tone: DotTone; label: string; className: string } {
  if (monitor.status === 'unchecked') {
    return { tone: 'neutral', label: 'Not checked yet', className: MUTED };
  }
  if (stale) {
    return {
      tone: 'neutral',
      label: monitor.status === 'up' ? 'Operational at the last check' : 'Down at the last check',
      className: MUTED,
    };
  }
  return monitor.status === 'up'
    ? { tone: 'up', label: 'Operational', className: 'text-emerald-700 dark:text-emerald-400' }
    : { tone: 'down', label: 'Down', className: 'text-red-700 dark:text-red-400' };
}

export function MonitorRow({
  monitor,
  now,
  stale,
}: {
  monitor: MonitorView;
  now: number;
  stale: boolean;
}) {
  const status = rowStatus(monitor, stale);

  return (
    <li className="rounded-xl border border-fd-border bg-fd-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="flex items-center gap-2 text-base font-medium text-fd-foreground">
          <StatusDot tone={status.tone} />
          {monitor.link ? (
            <a
              href={monitor.link}
              className="underline-offset-4 hover:underline"
              rel="noreferrer"
            >
              {monitor.name}
            </a>
          ) : (
            monitor.name
          )}
        </h2>
        <p className={`text-sm font-medium ${status.className}`}>{status.label}</p>
      </div>

      {monitor.tooltip ? (
        <p className="mt-1 text-xs text-fd-muted-foreground">{monitor.tooltip}</p>
      ) : null}

      {monitor.status === 'unchecked' ? (
        <p className={`mt-2 text-sm ${MUTED}`}>
          No check has run for this service yet, so its status is not known.
        </p>
      ) : null}

      {monitor.status === 'down' ? (
        <p className={`mt-2 text-sm ${stale ? MUTED : 'text-red-700 dark:text-red-400'}`}>
          {monitor.error ?? 'Not responding'}
          {monitor.downSince
            ? stale
              ? `, since ${formatAbsolute(monitor.downSince)}`
              : `, since ${formatAbsolute(monitor.downSince)} and lasting ${formatDuration(
                  now - monitor.downSince,
                )} so far`
            : null}
        </p>
      ) : null}

      <LatencyChart series={monitor.series} seconds={monitor.seriesSeconds} stale={stale} />

      <UptimeBar
        days={monitor.days}
        uptime={monitor.uptime}
        observedDays={monitor.observedDays}
      />

      {/* "Measured from": the location is where the check ran, not where Marfa is. */}
      {monitor.latencyMs === null ? null : (
        <p className="mt-3 border-t border-fd-border pt-3 text-xs text-fd-muted-foreground">
          Last check <span className="text-fd-foreground">{monitor.latencyMs} ms</span>
          {monitor.location ? `, measured from ${monitor.location}` : null}
        </p>
      )}
    </li>
  );
}

export function IncidentTable({
  incidents,
  stale,
  unwatched,
}: {
  incidents: Incident[];
  stale: boolean;
  // Some of the 90 days had no checks, so an empty list is not the same as nothing going wrong.
  unwatched: boolean;
}) {
  const events = groupIncidents(incidents);

  if (events.length === 0) {
    return (
      <p className="mt-4 text-sm text-fd-muted-foreground">
        No incidents recorded in the last 90 days
        {unwatched ? ', but checks had stopped for part of that time.' : '.'}
      </p>
    );
  }

  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-lg text-left text-sm">
        <thead>
          <tr className="border-b border-fd-border text-xs font-medium text-fd-muted-foreground">
            <th scope="col" className="py-2 pr-4 font-medium">
              Started
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Affected
            </th>
            <th scope="col" className="py-2 pr-4 font-medium">
              Duration
            </th>
            <th scope="col" className="py-2 font-medium">
              Cause
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-fd-border">
          {events.map((event) => (
            <tr key={`${event.monitorIds.join('-')}-${event.start}`}>
              <td className="py-2.5 pr-4 whitespace-nowrap text-fd-muted-foreground">
                {formatAbsolute(event.start)}
              </td>
              <td className="py-2.5 pr-4 text-fd-foreground">
                {event.monitorNames.join(', ')}
              </td>
              <td className="py-2.5 pr-4 whitespace-nowrap text-fd-muted-foreground">
                {event.end === null ? (
                  stale ? (
                    'Open at the last check'
                  ) : (
                    <span className="text-red-700 dark:text-red-400">Ongoing</span>
                  )
                ) : (
                  formatDuration(event.durationSeconds)
                )}
                {event.gapSeconds > 0 ? (
                  <span className="block text-xs">
                    Checks stopped for {formatDuration(event.gapSeconds)} of this
                  </span>
                ) : null}
              </td>
              <td className="py-2.5 text-fd-muted-foreground">
                {describeCause(event.error)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function GapList({ gaps }: { gaps: Gap[] }) {
  if (gaps.length === 0) return null;

  return (
    <section className="mt-12">
      <h2 className="text-base font-medium text-fd-foreground">When checks stopped</h2>
      <p className="mt-1 text-xs text-fd-muted-foreground">
        Nothing was checked during these times, so they count toward neither uptime nor
        the incident history.
      </p>
      <ul className="mt-4 space-y-1.5 text-sm text-fd-muted-foreground">
        {gaps.map((gap) => (
          <li key={gap.start}>
            {formatAbsolute(gap.start)} to {formatAbsolute(gap.end)}
            <span className="whitespace-nowrap"> ({formatDuration(gap.end - gap.start)})</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
