import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';
import { DocsError, NotFound } from '@/components/site';

export function getRouter() {
  return createTanStackRouter({
    routeTree,
    defaultPreload: 'intent',
    scrollRestoration: true,
    defaultNotFoundComponent: NotFound,
    // A thrown error otherwise reaches the router's own component, which
    // renders the message verbatim on a public page.
    defaultErrorComponent: DocsError,
  });
}
