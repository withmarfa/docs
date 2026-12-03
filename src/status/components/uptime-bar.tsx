import type { DayCell } from '../lib/state';
import { formatAbsolute, formatDuration, formatUptime } from '../lib/format';

const FILL: Record<DayCell['status'], string> = {
  up: 'bg-emerald-500',
  partial: 'bg-amber-400',
  down: 'bg-red-500',
  // A day before the checker ran: never painted green, which would claim days nobody watched.
  unknown: 'bg-fd-border',
};

function describe(day: DayCell): string {
  const date = formatAbsolute(day.start).replace(/,.*/, '');
  if (day.status === 'unknown') return `${date}: not monitored`;
  if (day.downSeconds === 0) return `${date}: no incidents`;
  return `${date}: down for ${formatDuration(day.downSeconds)}`;
}

export function UptimeBar({
  days,
  uptime,
  observedDays,
}: {
  days: DayCell[];
  uptime: number | null;
  observedDays: number;
}) {
  return (
    <div className="mt-4">
      <div className="flex h-9 items-stretch gap-px" role="img" aria-label="Daily availability over the last 90 days">
        {days.map((day) => (
          <span
            key={day.start}
            title={describe(day)}
            className={`min-w-0 flex-1 rounded-[1.5px] ${FILL[day.status]}`}
          />
        ))}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2 text-xs text-fd-muted-foreground">
        <span>90 days ago</span>
        <span className="text-fd-foreground">
          {uptime === null
            ? 'no history yet'
            : `${formatUptime(uptime)} over ${observedDays} day${observedDays === 1 ? '' : 's'}`}
        </span>
        <span>Today</span>
      </div>
    </div>
  );
}
