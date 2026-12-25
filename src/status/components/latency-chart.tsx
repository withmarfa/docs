import { formatSpan } from '../lib/format';

// Hand-drawn SVG, not a charting library: a dependency conflicts with the lockfile of every concurrent worktree.
// `stale` is the checker having stopped: the series then ends at its last check, not now.
export function LatencyChart({
  series,
  seconds,
  stale,
}: {
  series: number[];
  seconds: number;
  stale: boolean;
}) {
  if (series.length < 2) return null;

  const width = 600;
  const height = 56;
  const pad = 3;
  const max = Math.max(...series);
  const min = Math.min(...series);
  // A flat series would otherwise divide by zero and draw a line off the top.
  const span = max - min || 1;

  const x = (index: number) => (index / (series.length - 1)) * width;
  const y = (ping: number) => height - pad - ((ping - min) / span) * (height - pad * 2);

  const points = series.map((ping, index) => `${x(index).toFixed(1)},${y(ping).toFixed(1)}`);
  const area = `0,${height} ${points.join(' ')} ${width},${height}`;

  const before = stale ? 'before' : 'ago';

  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between gap-2 text-xs text-fd-muted-foreground">
        <span>Response time</span>
        <span>
          <span className="text-fd-foreground">{min}</span> to{' '}
          <span className="text-fd-foreground">{max}</span> ms
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="mt-1.5 h-14 w-full"
        role="img"
        aria-label={`Response time over the ${
          stale
            ? `${formatSpan(seconds, 'long')} before the last check`
            : `last ${formatSpan(seconds, 'long')}`
        }, between ${min} and ${max} milliseconds`}
      >
        {[0.25, 0.5, 0.75].map((at) => (
          <line
            key={at}
            x1={width * at}
            x2={width * at}
            y1={0}
            y2={height}
            className="stroke-fd-border"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <polygon
          points={area}
          className={stale ? 'fill-zinc-500/10' : 'fill-emerald-500/10'}
        />
        <polyline
          points={points.join(' ')}
          fill="none"
          className={
            stale
              ? 'stroke-zinc-500 dark:stroke-zinc-400'
              : 'stroke-emerald-600 dark:stroke-emerald-400'
          }
          strokeWidth={1.25}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      <div className="mt-1.5 flex items-baseline justify-between text-xs text-fd-muted-foreground">
        <span>
          {formatSpan(seconds, 'short')} {before}
        </span>
        <span>
          {formatSpan(seconds / 2, 'short')} {before}
        </span>
        <span>{stale ? 'Last check' : 'Now'}</span>
      </div>
    </div>
  );
}
