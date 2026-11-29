import { createFileRoute } from '@tanstack/react-router';
import { buildSitemap } from '@withmarfa/docs-kit/server';
import { siteUrl } from '@/lib/shared';
import { source } from '@/lib/source';

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      async GET() {
        return new Response(buildSitemap(siteUrl, source), {
          headers: { 'content-type': 'application/xml; charset=utf-8' },
        });
      },
    },
  },
});
