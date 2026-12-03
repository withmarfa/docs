import type { StatusView } from '../lib/state';
import { formatAge } from '../lib/format';
import { StatusDot } from './status-rows';

export function StatusHeader({ view, now }: { view: StatusView; now: number }) {
  const up = view.allUp;

  return (
    <header>
      <div
        className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border p-4 sm:p-5 ${
          up
            ? 'border-emerald-200/80 bg-emerald-50/80 dark:border-emerald-900/60 dark:bg-emerald-950/40'
            : 'border-red-200/80 bg-red-50/80 dark:border-red-900/60 dark:bg-red-950/40'
        }`}
      >
        <h1 className="flex items-center gap-2.5 text-lg font-medium text-fd-foreground">
          <StatusDot up={up} />
          {up
            ? 'All systems operational'
            : `${view.downCount} of ${view.monitors.length} systems down`}
        </h1>
        {/*
          The check time is the point of this card, not a footnote. A stopped
          checker and a healthy fleet both produce a page full of green, and
          this line is the only thing that separates them.
        */}
        <p className="text-sm text-fd-muted-foreground">
          Checked {formatAge(view.lastUpdate, now)}
        </p>
      </div>
    </header>
  );
}

// Not a quiet empty state: nothing recorded is not the same as nothing wrong.
export function EmptyStore() {
  return (
    <header>
      <h1 className="text-xl font-semibold tracking-tight text-fd-foreground sm:text-2xl">
        No recent checks recorded
      </h1>
      <p className="mt-3 rounded-xl border border-fd-border bg-fd-card p-4 text-sm text-fd-muted-foreground sm:p-5">
        This page reports what the checker last wrote, so an empty store means the
        checks themselves have stopped rather than that anything is known to be
        healthy.
      </p>
    </header>
  );
}
