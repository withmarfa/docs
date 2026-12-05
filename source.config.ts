import { defineConfig, defineDocs } from 'fumadocs-mdx/config';
import { pageSchema } from 'fumadocs-core/source/schema';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { codeOptions, llmsCopy, rehypeTableLabels } from '@withmarfa/docs-kit/config';
import { apiMapMarkdown, buildApiMap, type Areas, type Spec } from './src/lib/api-map';
import { changelogMarkdown, remarkChangelogIndex, type Release } from './src/lib/changelog';
import { sseLanguage } from './src/lib/sse-language';
import { rehypeFieldTables } from './src/lib/field-tables';
import { remarkIcons } from './src/lib/remark-icons';
import { remarkSearchRecords } from './src/lib/search-records';

function readReleases(): Release[] {
  return JSON.parse(readFileSync('src/generated/changelog.json', 'utf8'));
}

function readApiMap() {
  const spec: Spec = JSON.parse(readFileSync('openapi.json', 'utf8'));
  const areas: Areas = JSON.parse(readFileSync('src/lib/api-map-areas.json', 'utf8'));
  return buildApiMap(spec, areas);
}

const llms = llmsCopy({
  wrappers: ['ReferenceList'],
  rewrites: {
    Icon: ({ attribute }) => attribute('markdown') ?? '',
    Sequence: ({ attribute, inner }) => `**${attribute('title') ?? ''}**\n\n${inner()}`,
    Changelog: () => changelogMarkdown(readReleases()),
    ApiMap: () => apiMapMarkdown(readApiMap()),
  },
});

export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    schema: pageSchema.extend({
      identifier: z.string().optional(),
      headTitle: z.string().optional(),
      sidebar_label: z.string().min(1).optional(),
      kind: z.string().optional(),
    }),
    postprocess: {
      includeProcessedMarkdown: llms.options,
    },
  },
});

export default defineConfig({
  mdxOptions: {
    // Runs before Fumadocs's structure step so the search index holds the Changelog's notes.
    remarkPlugins: (plugins) => [remarkChangelogIndex(readReleases), remarkIcons(), ...plugins, remarkSearchRecords, llms.plugin],
    valueToExport: ['pageIcon'],
    // fumadocs-core 16.19.11 indexes a kept component as its tag; remarkSearchRecords writes the export, so Fumadocs's own is off.
    remarkStructureOptions: { filterElement: () => false, exportAs: false },
    rehypePlugins: (plugins) => [...plugins, rehypeTableLabels, rehypeFieldTables],
    rehypeCodeOptions: codeOptions({ langs: [sseLanguage as never] }),
  },
});
