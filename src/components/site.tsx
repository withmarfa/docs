import {
  DocsError as KitDocsError,
  GitHubIcon,
  NotFound as KitNotFound,
  NpmIcon,
  baseOptions,
  createDocsHeaders,
  createSections,
  type DocsHeaderSite,
  type HeaderLink,
} from '@withmarfa/docs-kit';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { appName, gitConfig } from '@/lib/shared';
import { StatusIndicator } from './status-indicator';

// Every page's address starts with its tab's segment (`/use/sync-a-folder`,
// `/reference/cli`). Home's segment is the root, so a page that starts with no
// other tab's segment belongs to Home: `/`, `/quickstart`, `/glossary`.
//
// The top-level sections, drawn as pills in the middle of the top bar and, below
// 1024px, at the top of the sidebar and the phone drawer (the kit's `sidebar`
// slot). `href` is the first page in the section's sidebar. The layout's own tab
// dropdown is off (`tabs={false}`), but the page tree's root folders still scope
// the sidebar by URL.
export const SECTIONS = createSections([
  { label: 'Home', href: '/' },
  { label: 'Use', href: '/use/from-an-agent', prefix: '/use' },
  { label: 'Run', href: '/run/choose-where-to-run', prefix: '/run' },
  { label: 'Build', href: '/build/architecture', prefix: '/build' },
  { label: 'Catalog', href: '/catalog/items', prefix: '/catalog' },
  { label: 'Reference', href: '/reference/api', prefix: '/reference' },
]);

const links: HeaderLink[] = [
  { label: 'npm', href: `https://www.npmjs.com/org/${gitConfig.user}`, icon: <NpmIcon /> },
  { label: 'GitHub', href: `https://github.com/${gitConfig.user}/${gitConfig.repo}`, icon: <GitHubIcon /> },
];

/** What the docs put in the top bar. The status dot comes first, then the icon links. */
export const headerSite: DocsHeaderSite = {
  title: appName,
  sections: SECTIONS,
  extra: <StatusIndicator className="max-lg:hidden" />,
  links,
};

export const { DocsHeader, DocsHomeHeader, sidebar } = createDocsHeaders(headerSite);

/** The options the layouts take: the phone menu's footer shows the npm link and the appearance control. */
export function layoutOptions() {
  return baseOptions({
    title: appName,
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
    links: [links[0]],
  });
}

export function NotFound() {
  return (
    <KitNotFound
      layout={layoutOptions()}
      header={DocsHomeHeader}
      message="There's no page at this address. It may have moved, so start from the home page or the Quickstart."
      secondaryHref="/quickstart"
      secondaryLabel="Quickstart"
    />
  );
}

export function DocsError(props: ErrorComponentProps) {
  return <KitDocsError {...props} layout={layoutOptions()} header={DocsHomeHeader} />;
}
