
import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';
import {
  DEFAULT_SEARCH_LIMIT,
  MAX_SEARCH_LIMIT,
  fetchDocsPage,
  fetchDocsSection,
  listTopics,
  pathToSlugs,
  searchDocs,
} from '@/lib/docs-tools';

// Registered in this order, which `tools/list` returns. The Worker's request counting names a tool only if it is one of these.
export const DOCS_TOOL_NAMES = ['docs_search', 'docs_fetch', 'docs_list_topics'] as const;

export const SERVER_NAME = 'marfa-docs';
export const SERVER_VERSION = '1.0.0';

export const SERVER_INSTRUCTIONS = [
  'Marfa is one home for a person\'s files, notes and records, on a machine they choose, that every app and agent they approve works from. Search these docs before you answer what Marfa can or cannot do, and write your answer from what the pages say. This server reads only docs.marfa.so: it cannot reach a Marfa instance or anyone\'s data. To work with a person\'s data, connect to their own instance\'s MCP server, described at /reference/marfa-mcp-server.',
  'Use docs_search to find pages. It returns matching passages and page paths, never a written answer. Use docs_fetch with a path from a result to read the whole page as Markdown, or add section, a heading from that page, to read only that part of a long page. Use docs_list_topics to list every page.',
].join('\n\n');

const jsonText = (payload: unknown) => JSON.stringify(payload, null, 2);

function jsonError(payload: unknown) {
  return { content: [{ type: 'text' as const, text: jsonText(payload) }], isError: true };
}

// The same JSON is the text block, for a client that reads only `content`.
function structuredResult<T extends Record<string, unknown>>(payload: T) {
  return { content: [{ type: 'text' as const, text: jsonText(payload) }], structuredContent: payload };
}

const searchOutput = z.object({
  hits: z
    .array(
      z.object({
        title: z.string().describe('Page title.'),
        url: z.string().describe('Page path, such as "/build/files". Pass it to docs_fetch.'),
        snippets: z.array(z.string()).describe('Passages of the page that match the query, as plain text.'),
      }),
    )
    .describe('Matching pages, best first, one entry per page.'),
});

const topicsOutput = z.object({
  pages: z
    .array(
      z.object({
        title: z.string().describe('Page title.'),
        url: z.string().describe('Page path, such as "/build/files". Pass it to docs_fetch.'),
        description: z.string().nullable().describe('The page\'s one-sentence description, or null when it has none.'),
        breadcrumbs: z.array(z.string()).describe('The path segments of the page\'s url.'),
      }),
    )
    .describe('Every docs page.'),
});

export function createDocsServer(): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );

  server.registerTool(
    DOCS_TOOL_NAMES[0],
    {
      description:
        'Full-text search over the Marfa docs corpus. Returns up to `limit` hits, the best match first, each with a title, canonical URL, and snippets of matching content. It finds passages and links; it does not write an answer. Pass a hit\'s url to docs_fetch to read the page.',
      annotations: { readOnlyHint: true, openWorldHint: false },
      inputSchema: z.object({
        query: z.string().describe('Search query.'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_SEARCH_LIMIT)
          .optional()
          .describe(`Maximum hits to return (default ${DEFAULT_SEARCH_LIMIT}, max ${MAX_SEARCH_LIMIT}).`),
      }),
      outputSchema: searchOutput,
    },
    async ({ query, limit }) => structuredResult(await searchDocs(query, limit)),
  );

  server.registerTool(
    DOCS_TOOL_NAMES[1],
    {
      description:
        'Fetch the Markdown body of one docs page by its path, such as "/build/write-safely". Returns the same Markdown as the `<path>.md` copy: a heading with the page title and path, then the full prose with code blocks preserved. Pass `section`, a heading from the page, to get only that heading and what is under it; an unknown heading is an error that lists the page\'s headings.',
      annotations: { readOnlyHint: true, openWorldHint: false },
      inputSchema: z.object({
        path: z
          .string()
          .describe('Docs page path. Accepts "/x/y", "x/y", a full docs.marfa.so address, or any of them ending in ".md".'),
        section: z
          .string()
          .optional()
          .describe(
            'A heading on the page, by its text (any case) or its id. Returns only that heading and what is under it. Omit it for the whole page.',
          ),
      }),
    },
    async ({ path, section }) => {
      if (!path.trim()) {
        return jsonError({ error: 'invalid_path', message: '`path` is required' });
      }
      // `slugs` shows how the path was interpreted, which makes a near-miss diagnosable.
      const notFound = () =>
        jsonError({ error: 'not_found', message: `No docs page at ${path}`, path, slugs: pathToSlugs(path) });

      // A blank section is no section: some clients send every optional field.
      if (!section?.trim()) {
        const markdown = await fetchDocsPage(path);
        return markdown === null ? notFound() : { content: [{ type: 'text' as const, text: markdown }] };
      }

      const result = await fetchDocsSection(path, section);
      switch (result.status) {
        case 'ok':
          return { content: [{ type: 'text' as const, text: result.markdown }] };
        case 'page_not_found':
          return notFound();
        case 'section_not_found':
          return jsonError({
            error: 'section_not_found',
            message: `No section "${section}" on ${path}`,
            path,
            section,
            headings: result.headings,
          });
      }
    },
  );

  server.registerTool(
    DOCS_TOOL_NAMES[2],
    {
      description:
        'List every docs page as a flat array of { title, url, description, breadcrumbs } entries. Use to discover the full taxonomy without traversing the navigation tree.',
      annotations: { readOnlyHint: true, openWorldHint: false },
      inputSchema: z.object({}),
      outputSchema: topicsOutput,
    },
    async () => structuredResult(listTopics()),
  );

  return server;
}
