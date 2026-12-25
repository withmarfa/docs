import type { Site } from '@withmarfa/docs-kit';

export const appName = 'Marfa Docs';
// Search engines and link previews get this address; the Worker also answers on other hosts, such as a preview, which must not become canonical.
export const siteUrl = 'https://docs.marfa.so';
// Docs live at the site root, with no `/docs` prefix; a named empty string so URL builders share one source.
export const docsRoute = '';

export const site: Site = { name: appName, url: siteUrl };

export const gitConfig = {
  user: 'withmarfa',
  repo: 'docs',
  branch: 'main',
};

// Shared by the status page, its JSON endpoint and the docs navbar indicator; the store can hold retired monitors, so each reports only these.
export const statusUrl = 'https://status.marfa.so';
export const PUBLIC_MONITORS = ['docs', 'cloud'] as const;
// The status page's names for them, for a monitor the checker has sent no label for.
export const PUBLIC_MONITOR_NAMES: Record<string, string> = {
  docs: 'Documentation',
  cloud: 'Marfa Cloud',
};
