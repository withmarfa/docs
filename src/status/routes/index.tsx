import { createFileRoute } from '@tanstack/react-router';
import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions } from '../layout';
import { loadStatus } from '../lib/load';
import { EmptyStore, StatusHeader } from '../components/status-header';
import { GapList, IncidentTable, MonitorRow } from '../components/status-rows';
import { HISTORY_WINDOW_SECONDS } from '../lib/state';

export const Route = createFileRoute('/')({
  loader: async () => await loadStatus(),
  // The JSON endpoint's thirty seconds: the store is rewritten every few minutes, so a longer window would hold a resolved outage on screen.
  headers: () => ({ 'cache-control': 'public, max-age=30' }),
  component: StatusPage,
});

function StatusPage() {
  const { view, now } = Route.useLoaderData();
  const recentGaps = view.gaps.filter((gap) => gap.end > now - HISTORY_WINDOW_SECONDS);

  return (
    <HomeLayout {...baseOptions()}>
      <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:py-16">
        {view.empty ? (
          <EmptyStore />
        ) : (
          <>
            <StatusHeader view={view} now={now} />

            {view.stale ? (
              <p className="mt-8 text-sm text-fd-muted-foreground">
                What the last check found:
              </p>
            ) : null}

            <ul className={`${view.stale ? 'mt-3' : 'mt-8'} space-y-3`}>
              {view.monitors.map((monitor) => (
                <MonitorRow key={monitor.id} monitor={monitor} now={now} stale={view.stale} />
              ))}
            </ul>

            <section className="mt-12">
              <h2 className="text-base font-medium text-fd-foreground">Incident history</h2>
              <p className="mt-1 text-xs text-fd-muted-foreground">
                Recorded automatically from the checks. Nobody adds to this list by hand.
              </p>
              <IncidentTable
                incidents={view.incidents}
                stale={view.stale}
                unwatched={view.stale || recentGaps.length > 0}
              />
            </section>

            <GapList gaps={recentGaps} />
          </>
        )}

        <footer className="mt-12 flex gap-4 border-t border-fd-border pt-6 text-xs text-fd-muted-foreground">
          <a href="/api/data" className="underline underline-offset-4 hover:text-fd-foreground">
            JSON
          </a>
          <a href="/feed.xml" className="underline underline-offset-4 hover:text-fd-foreground">
            Atom
          </a>
        </footer>
      </main>
    </HomeLayout>
  );
}
