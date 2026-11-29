import { loader } from 'fumadocs-core/source';
import { docs } from 'collections/server';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { docsRoute } from './shared';
import { openapi } from './openapi';
import rawSpec from '../../openapi.json';
import { createSourceHelpers, sidebarLabelPlugin } from '@withmarfa/docs-kit/server';
import { unlinkMissingPages } from './changelog';

export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    openapi: await openapi.staticSource({ baseDir: 'reference/api', groupBy: 'tag' }),
  },
  {
    baseUrl: docsRoute,
    plugins: [openapi.loaderPlugin(), lucideIconsPlugin(), sidebarLabelPlugin()],
  },
);

const operationTags = new Map(
  Object.values(rawSpec.paths as Record<string, Record<string, { operationId?: string; tags?: string[] }>>).flatMap(
    (item) => Object.values(item).flatMap((op) => (op.operationId && op.tags?.[0] ? [[op.operationId, op.tags[0]] as const] : [])),
  ),
);

/**
 * The name in browser tabs and search results of an operation page whose
 * summary another page shares: the summary with its tag. An operation page has
 * no frontmatter to set `headTitle` in, and two operations under different
 * tags may share a summary.
 */
export function operationHeadTitle(page: (typeof source)['$inferPage']): string | undefined {
  if (page.type !== 'openapi') return undefined;
  const title = page.data.title ?? '';
  const tag = operationTags.get(page.slugs.at(-1) ?? '');
  const shared = source.getPages().some((other) => other.url !== page.url && other.data.title === title);
  return shared && tag ? `${title} (${tag})` : undefined;
}

export const {
  markdownPathToSlugs,
  findPage,
  slugsToMarkdownPath,
  getLLMText,
  markdownResponse,
  hasMarkdown,
  pageForPath,
  inLlmsFull,
  getLlmsFullText,
} = createSourceHelpers(source, {
  docsRoute,
  // Old release notes link removed pages; the page draws those as text, so the copy does too.
  transformText: (page, text) =>
    page.url === '/changelog' ? unlinkMissingPages(text, new Set(source.getPages().map((p) => p.url))) : text,
  // A Catalog type page names its identifier in frontmatter, which the header shows, so the copy writes it too.
  preamble: (page) => {
    const identifier = 'identifier' in page.data ? page.data.identifier : undefined;
    return identifier ? `Identifier: \`${identifier}\`\n\n` : '';
  },
  // The written pages. The generated operation pages and the changelog stay out; each keeps its own `.md` copy.
  inLlmsFull: (page) => page.type !== 'openapi' && page.url !== '/changelog',
});
