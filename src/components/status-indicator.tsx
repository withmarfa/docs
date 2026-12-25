import { useEffect, useState } from 'react';
import { cn, iconButton } from '@withmarfa/docs-kit';
import { PUBLIC_MONITORS, statusUrl } from '@/lib/shared';

type ApiResponse = {
  stale?: boolean;
  monitors?: Record<string, { up?: boolean }>;
};

// Fails closed: nothing renders on an error, a timeout or an unreadable response, so a fault in its own fetch is never reported as a Marfa outage. Cross-origin, not a second database binding on this Worker.
export function StatusIndicator({ className }: { className?: string }) {
  const [allUp, setAllUp] = useState<boolean | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);

    fetch(`${statusUrl}/api/data`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: ApiResponse | null) => {
        // Only an explicit `false`: a response that does not say whether the checks are running is not shown as fine.
        if (!data?.monitors || data.stale !== false) return;
        const monitors = data.monitors;
        const rendered = PUBLIC_MONITORS.map((id) => monitors[id]).filter(Boolean);
        if (rendered.length !== PUBLIC_MONITORS.length) return;
        setAllUp(rendered.every((monitor) => monitor?.up === true));
      })
      .catch(() => {
        // Silent: no answer is the correct answer.
      })
      .finally(() => clearTimeout(timer));

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  // Also the server render, so hydration has nothing to disagree with.
  if (allUp === null) return null;

  const label = allUp ? 'All systems operational' : 'Service disruption';

  return (
    <a
      href={statusUrl}
      rel="noreferrer"
      // `title`, not a tooltip component: the icons beside it are plain anchors with titles.
      title={label}
      aria-label={label}
      className={cn(iconButton, className)}
    >
      <span
        className={`size-2 rounded-full ${allUp ? 'bg-emerald-500' : 'bg-red-500'}`}
        aria-hidden
      />
    </a>
  );
}
