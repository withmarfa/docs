import { loader, type MetaData, type Source } from 'fumadocs-core/source';
import { docs } from 'collections/server';
import { lucideIconsPlugin } from 'fumadocs-core/source/lucide-icons';
import { openapiPlugin } from 'fumadocs-openapi/server';
import reference from 'virtual:api-reference';
import { tagSlug } from './api-map';
import type { ApiPageData, ApiPageProps } from './openapi';
import { docsRoute } from './shared';
import { createSourceHelpers, sidebarLabelPlugin } from '@withmarfa/docs-kit/server';
import { unlinkMissingPages } from './changelog';

type OperationPageData = ApiPageData & { getOpenAPIPageProps: () => Promise<ApiPageProps> };

const operations: Source<{ pageData: OperationPageData; metaData: MetaData }> = {
  files: reference.pages.map(({ props, ...page }) => ({
    ...page,
    data: {
      ...page.data,
      // Imported when a page is rendered, because the Worker's startup parses every static import.
      getOpenAPIPageProps: async () => ({ payload: (await import('virtual:api-reference/payload')).default, ...props }),
    },
  })),
};

export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    openapi: operations,
  },
  {
    baseUrl: docsRoute,
    // `createOpenAPI().loaderPlugin()` is the same plugin, but brings the package's document code into the Worker's startup.
    plugins: [openapiPlugin(), lucideIconsPlugin(), sidebarLabelPlugin()],
  },
);

// An operation page has no frontmatter to hold `headTitle`, and operations under different tags may share a summary, so the title adds the tag.
export function operationHeadTitle(page: (typeof source)['$inferPage']): string | undefined {
  if (page.type !== 'openapi') return undefined;
  const title = page.data.title ?? '';
  const tag = reference.tags.find(({ name }) => tagSlug(name) === page.slugs.at(-2))?.name;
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
