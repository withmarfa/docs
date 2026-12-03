import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';
import { StatusError, StatusNotFound } from './components/status-error';

export function getRouter() {
  return createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    // Without these the router's default error component prints the thrown message verbatim, which can include the store's table name.
    defaultErrorComponent: StatusError,
    defaultNotFoundComponent: StatusNotFound,
  });
}
