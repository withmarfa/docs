import { createFileRoute, notFound } from '@tanstack/react-router';
import { DocsLayout } from 'fumadocs-ui/layouts/notebook';
import { createServerFn } from '@tanstack/react-start';
import { operationHeadTitle, slugsToMarkdownPath, source } from '@/lib/source';
import { regroupApiReference } from '@/lib/api-reference-tree';
import browserCollections from 'collections/browser';
import { DocsBody, DocsPage, DocsTitle } from 'fumadocs-ui/layouts/notebook/page';
import { gitConfig, site } from '@/lib/shared';
import changelog from '@/generated/changelog.json';
import { releaseToc, type Release } from '@/lib/changelog';
import { DocsHeader, layoutOptions, sidebar } from '@/components/site';
import { Icon } from '@/components/icon';
import type { IconData } from '@/lib/icons';
import { SidebarFooter } from '@/components/release-label';
import {
  useFumadocsLoader,
  deserializePageTree,
  type SerializedPageTree,
} from 'fumadocs-core/source/client';
import { Suspense } from 'react';
import {
  PageActions,
  PageFooter,
  PageHeader,
  PageTableOfContents,
  PageTableOfContentsPopover,
  fullTitles,
  pageHead,
  pageTitleClass,
} from '@withmarfa/docs-kit';
import { useMDXComponents } from '@/components/mdx';
import { APIPage } from '@/components/api-page';

const sidebarOptions = {
  defaultOpenLevel: 0,
  collapsible: false,
  footer: SidebarFooter,
};

export const Route = createFileRoute('/$')({
  component: Page,
  loader: async ({ params }) => {
    const splat = params._splat ?? '';
    const slugs = splat === '' ? [] : splat.split('/');
    const data = await serverLoader({ data: slugs });
    if (data.kind === 'docs') {
      await clientLoader.preload(data.path);
    }
    return data;
  },
  head: ({ loaderData }) => pageHead(site, loaderData),
});

const serverLoader = createServerFn({
  method: 'GET',
})
  .validator((slugs: string[]) => slugs)
  .handler(async ({ data: slugs }) => {
    const page = source.getPage(slugs);
    if (!page) throw notFound();

    const titles = fullTitles(source.getPages());
    const pageTree = await source.serializePageTree(
      regroupApiReference(source.getPageTree()),
    );

    if (page.type === 'openapi') {
      return {
        kind: 'openapi' as const,
        title: page.data.title ?? '',
        headTitle: operationHeadTitle(page),
        description: page.data.description ?? '',
        url: page.url,
        markdownUrl: slugsToMarkdownPath(page.slugs).url,
        apiProps: await page.data.getOpenAPIPageProps(),
        titles,
        pageTree,
      };
    }

    return {
      kind: 'docs' as const,
      title: page.data.title ?? '',
      headTitle: page.data.headTitle,
      description: page.data.description ?? '',
      url: page.url,
      path: page.path,
      markdownUrl: slugsToMarkdownPath(page.slugs).url,
      titles,
      pageTree,
    };
  });

const clientLoader = browserCollections.docs.createClientLoader({
  component(
    { toc, frontmatter, default: MDX, ...exported },
    {
      markdownUrl,
      path,
      titles,
      url,
    }: {
      markdownUrl: string;
      path: string;
      titles: Record<string, string>;
      url: string;
    },
  ) {
    const { pageIcon } = exported as { pageIcon?: IconData };
    // A component draws the Changelog's releases, so its headings are not in the compiled table of contents.
    const entries = path === '(home)/changelog.mdx' ? [...toc, ...releaseToc(changelog as Release[])] : toc;
    return (
      // The TOC column stays reserved on every narrative page, but real entries show only from two headings; an empty toc renders Fumadocs's hidden placeholder.
      <DocsPage
        toc={entries.length > 1 ? entries : []}
        tableOfContent={{
          enabled: true,
          component: <PageTableOfContents />,
        }}
        tableOfContentPopover={{
          enabled: entries.length > 1,
          component: <PageTableOfContentsPopover />,
        }}
        footer={{ component: <PageFooter className="mt-12" titles={titles} /> }}
      >
        <PageHeader
          title={frontmatter.title}
          icon={pageIcon ? <Icon {...pageIcon} className="marfa-title-icon" /> : null}
          description={frontmatter.description}
          descriptionClassName={frontmatter.identifier ? 'mb-0' : undefined}
          markdownUrl={markdownUrl}
          githubUrl={`https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}/content/docs/${path}`}
        >
          {frontmatter.identifier ? (
            <p className="marfa-identifier">
              <span>Identifier</span>
              <code>{frontmatter.identifier}</code>
            </p>
          ) : null}
        </PageHeader>
        <DocsBody>
          <MDX components={useMDXComponents()} />
        </DocsBody>
      </DocsPage>
    );
  },
});

function Page() {
  const data = Route.useLoaderData();

  if (data.kind === 'openapi') {
    return <OpenAPIView data={data} />;
  }
  return <DocsView data={data} />;
}

function OpenAPIView({
  data,
}: {
  data: {
    title: string;
    description: string;
    markdownUrl: string;
    apiProps: Parameters<typeof APIPage>[0];
    titles: Record<string, string>;
    pageTree: SerializedPageTree;
  };
}) {
  const pageTree = deserializePageTree(data.pageTree);
  const layout = layoutOptions();
  return (
    <DocsLayout
      {...layout}
      nav={{ ...layout.nav, mode: 'top' }}
      slots={{ ...layout.slots, header: DocsHeader, sidebar }}
      tree={pageTree}
      tabs={false}
      sidebar={sidebarOptions}
    >
      <DocsPage
        full
        // An empty TOC column keeps the grid symmetric, centring the 680px body; the code rail (api-page.tsx) extends into it.
        tableOfContent={{ enabled: true }}
        toc={[]}
        footer={{ component: <PageFooter className="mt-12" titles={data.titles} /> }}
      >
        {/* The breadcrumb, title, body, and footer are each centred at 680px (in
            app.css) so they sit screen-centred like a narrative page; the code
            rail extends to the right of the centred body. Title on the left, the
            Copy Markdown button at the body's top-right. */}
        <div className="flex flex-row flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-[min(100%,12rem)] flex-1">
            <DocsTitle className={pageTitleClass}>{data.title}</DocsTitle>
          </div>
          <div className="shrink-0">
            <PageActions markdownUrl={data.markdownUrl} />
          </div>
        </div>
        <DocsBody>
          <Suspense>
            {/* Title comes from DocsTitle above (paired with the Copy button).
                Let APIPage render the operation description through its own
                markdown pipeline so inline `code` renders as code, not raw
                backticks. */}
            <APIPage {...data.apiProps} showTitle={false} />
          </Suspense>
        </DocsBody>
      </DocsPage>
    </DocsLayout>
  );
}

function DocsView({
  data,
}: {
  data: {
    kind: 'docs';
    path: string;
    url: string;
    markdownUrl: string;
    titles: Record<string, string>;
    pageTree: SerializedPageTree;
  };
}) {
  const { path, url, pageTree, markdownUrl, titles } = useFumadocsLoader(data);
  const layout = layoutOptions();

  return (
    <DocsLayout
      {...layout}
      nav={{ ...layout.nav, mode: 'top' }}
      slots={{ ...layout.slots, header: DocsHeader, sidebar }}
      tree={pageTree}
      tabs={false}
      sidebar={sidebarOptions}
    >
      <Suspense>{clientLoader.useContent(path, { markdownUrl, path, titles, url })}</Suspense>
    </DocsLayout>
  );
}
