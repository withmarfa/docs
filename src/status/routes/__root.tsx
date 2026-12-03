import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router';
import { RootProvider } from 'fumadocs-ui/provider/tanstack';
// The docs site's stylesheet, shared so the two sites read as one product.
import appCss from '../../styles/app.css?url';
import { Analytics, PointerFocus } from '@withmarfa/docs-kit';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Marfa Status' },
      {
        name: 'description',
        content: 'Current availability of the Marfa API, file storage and documentation.',
      },
    ],
    links: [
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'icon', href: '/favicon.png', type: 'image/png', sizes: '96x96' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  component: RootComponent,
});

function RootComponent() {
  return (
    <html suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="flex min-h-screen flex-col">
        {/* Search stays off: the provider's default dialog brings a full Markdown pipeline to the page that must load when others do not. */}
        <RootProvider search={{ enabled: false }}>
          <Outlet />
        </RootProvider>
        <Scripts />
        <Analytics site="status" posthogKey={__POSTHOG_KEY__} />
        <PointerFocus />
      </body>
    </html>
  );
}
