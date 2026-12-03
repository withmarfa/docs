import { createFileRoute } from '@tanstack/react-router';

// The commit baked in at build time, so it describes the bundle served; publishing is a deploy from a shell, and a missed publish must be visible.
export const Route = createFileRoute('/version.json')({
  server: {
    handlers: {
      GET() {
        return new Response(
          JSON.stringify(
            { commit: __BUILD_COMMIT__, built_at: __BUILD_TIME__ },
            null,
            2,
          ),
          {
            headers: {
              'content-type': 'application/json; charset=utf-8',
              // Never cached: "what is live right now" is the whole job.
              'cache-control': 'no-store',
            },
          },
        );
      },
    },
  },
});
