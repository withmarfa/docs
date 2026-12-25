import { createFileRoute } from '@tanstack/react-router';
import { readStore } from '../../lib/store';
import { parseMeta, parseState } from '../../lib/state';
import { API_HEADERS, buildApiResponse } from '../../lib/api';

export const Route = createFileRoute('/api/data')({
  server: {
    handlers: {
      async GET() {
        const raw = await readStore();
        const state = parseState(raw.state);
        const now = Math.floor(Date.now() / 1000);

        if (state.lastUpdate === 0) {
          return new Response(JSON.stringify({ error: 'No data available' }), {
            status: 500,
            headers: API_HEADERS,
          });
        }

        return new Response(
          JSON.stringify(buildApiResponse(state, parseMeta(raw.meta), now)),
          { headers: API_HEADERS },
        );
      },
      OPTIONS() {
        return new Response(null, { status: 204, headers: API_HEADERS });
      },
    },
  },
});
