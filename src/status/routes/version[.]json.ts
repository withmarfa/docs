import { createFileRoute } from '@tanstack/react-router';

// The publish workflow proves a deploy landed by fetching this; the two Workers publish independently, so each needs its own.
export const Route = createFileRoute('/version.json')({
  server: {
    handlers: {
      GET() {
        return new Response(
          JSON.stringify({ commit: __BUILD_COMMIT__, built_at: __BUILD_TIME__ }, null, 2),
          {
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': 'no-store',
            },
          },
        );
      },
    },
  },
});
