import { createFileRoute } from '@tanstack/react-router';
import { readStore } from '../lib/store';
import { PUBLIC_MONITORS, buildView, parseMeta, parseState } from '../lib/state';
import { buildAtomFeed, feedEntries } from '../lib/feed';

export const Route = createFileRoute('/feed.xml')({
  server: {
    handlers: {
      async GET() {
        const raw = await readStore();
        const now = Math.floor(Date.now() / 1000);
        const view = buildView(
          parseState(raw.state),
          parseMeta(raw.meta),
          PUBLIC_MONITORS,
          now,
        );

        return new Response(buildAtomFeed(feedEntries(view, now), now), {
          headers: {
            'content-type': 'application/atom+xml; charset=utf-8',
            'cache-control': 'public, max-age=300',
          },
        });
      },
    },
  },
});
