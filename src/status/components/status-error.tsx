import { HomeLayout } from 'fumadocs-ui/layouts/home';
import { baseOptions, DOCS_URL } from '../layout';
import { ErrorPage, reportError } from '@withmarfa/docs-kit';
import type { ErrorComponentProps } from '@tanstack/react-router';

// A generic apology would mislead: someone who cannot load this page must not conclude the watched services are fine, so it points at the JSON endpoint, a different route that often still serves.
export function StatusError({ error }: ErrorComponentProps) {
  if (typeof console !== 'undefined') console.error(error);
  // And to error tracking, which is the half nobody is watching.
  reportError(error);

  return (
    <HomeLayout {...baseOptions()}>
      <ErrorPage
        message="This page could not read what the checker last recorded, so it cannot tell you whether Marfa is available. That is a fault here, and not necessarily in the services this page watches."
        primaryHref="/"
        primaryLabel="Try again"
        secondaryHref="/api/data"
        secondaryLabel="Read the raw JSON"
      />
    </HomeLayout>
  );
}

export function StatusNotFound() {
  return (
    <HomeLayout {...baseOptions()}>
      <ErrorPage
        title="Page not found"
        message="This site carries the current status of Marfa and nothing else."
        primaryHref="/"
        primaryLabel="Current status"
        secondaryHref={DOCS_URL}
        secondaryLabel="Documentation"
      />
    </HomeLayout>
  );
}
