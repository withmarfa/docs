import type { StatusView } from '../lib/state';
import { formatAbsolute, formatAge } from '../lib/format';
import { statusHeadline } from '../lib/headline';
import type { Tone } from '../lib/headline';
import { StatusDot } from './status-rows';
import type { DotTone } from './status-rows';

const BOX: Record<Tone, string> = {
  up: 'border-emerald-200/80 bg-emerald-50/80 dark:border-emerald-900/60 dark:bg-emerald-950/40',
  down: 'border-red-200/80 bg-red-50/80 dark:border-red-900/60 dark:bg-red-950/40',
  stopped: 'border-amber-300/80 bg-amber-50/80 dark:border-amber-900/60 dark:bg-amber-950/40',
  pending: 'border-fd-border bg-fd-card',
};

const DOT: Record<Tone, DotTone> = {
  up: 'up',
  down: 'down',
  stopped: 'stopped',
  pending: 'neutral',
};

export function StatusHeader({ view, now }: { view: StatusView; now: number }) {
  const { tone, title } = statusHeadline(view);

  return (
    <header>
      <div
        className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border p-4 sm:p-5 ${BOX[tone]}`}
      >
        <h1 className="flex items-center gap-2.5 text-lg font-medium text-fd-foreground">
          <StatusDot tone={DOT[tone]} />
          {title}
        </h1>
        {view.stale ? (
          <p className="basis-full text-sm text-fd-muted-foreground">
            {view.lastUpdate > now
              ? `The last check is dated ${formatAbsolute(view.lastUpdate)}, which has not happened yet, so when it ran is not known.`
              : `The last check ran ${formatAge(view.lastUpdate, now)}, on ${formatAbsolute(view.lastUpdate)}.`}{' '}
            Everything below is from that check, so it may not be true now.
          </p>
        ) : (
          <p className="text-sm text-fd-muted-foreground">
            Checked {formatAge(view.lastUpdate, now)}
          </p>
        )}
      </div>
    </header>
  );
}

// Not a quiet empty state: nothing recorded is not the same as nothing wrong.
export function EmptyStore() {
  return (
    <header>
      <h1 className="text-xl font-semibold tracking-tight text-fd-foreground sm:text-2xl">
        No checks recorded
      </h1>
      <p className="mt-3 rounded-xl border border-fd-border bg-fd-card p-4 text-sm text-fd-muted-foreground sm:p-5">
        Either no check has run yet or the checks have stopped. This page can't say
        whether Marfa is available.
      </p>
    </header>
  );
}
