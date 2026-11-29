import { createIndexBuilders } from '@withmarfa/docs-kit/server';
import { isTagFolder, regroupApiReference } from '@/lib/api-reference-tree';
import { hasMarkdown, slugsToMarkdownPath, source } from '@/lib/source';
import { siteUrl } from '@/lib/shared';

const index = createIndexBuilders({
  source,
  siteUrl,
  slugsToMarkdownPath,
  hasMarkdown,
  // The API reference's groups in the description's order, each tag a heading of its own.
  transformTree: regroupApiReference,
  isGroupFolder: isTagFolder,
});

/**
 * A hierarchical index of the docs (Anthropic claude_code_docs_map.md pattern),
 * read from the page tree so it has the same tabs, groups and order as the
 * sidebar: each tab is an H2, each sidebar group or API tag an H3, and each
 * page a Markdown link. Served at `/docs-map.md` for agents that want one fetch with every page
 * and its address.
 */
export function buildDocsMap(): string {
  return index.docsMap(
    [
      '# Marfa documentation map',
      '',
      'Every page on docs.marfa.so, as the sidebar groups them. Each link goes to the HTML page; add `.md` to a path for its Markdown copy, such as `/items-and-types.md`.',
      '',
    ],
  );
}

/**
 * `/llms.txt` in the llmstxt.org shape: the project's name, a one-line summary,
 * how to read the docs, then every page by tab and sidebar group. A written
 * page links to its Markdown copy. An API operation links to its HTML page,
 * because its Markdown copy holds only its title and description.
 */
export function buildLlmsTxt(): string {
  return index.llmsTxt(
    [
      '# Marfa',
      '',
      "> Marfa is a server you run yourself that holds one person's data in one place, in types every app understands, so the apps, scripts and AI agents they allow can read and write it through one HTTP API.",
      '',
      `These docs cover what Marfa is, running an instance, building apps, connectors and agents on it, and the API. Each written page below links to its Markdown copy, and the same address without \`.md\` is the HTML. A request for a page's address with \`Accept: text/markdown\` gets the Markdown copy too. \`${siteUrl}/docs-map.md\` is this index with HTML links.`,
      '',
      `\`${siteUrl}/llms-full.txt\` holds the written pages in one file. It leaves out the API operations and the changelog. The changelog is long, and an operation's Markdown copy holds only its title and description, so each API operation links to its HTML page, which holds its full request and response. The API description with every operation is \`openapi.json\` in https://github.com/withmarfa/marfa. The changelog's Markdown copy is \`${siteUrl}/changelog.md\`. The docs MCP server at \`${siteUrl}/mcp\` searches every page, including the operations and the changelog, and its \`docs_fetch\` tool reads one page. It reaches no one's data: each Marfa instance serves its own MCP server at \`/mcp\`, which \`${siteUrl}/reference/marfa-mcp-server.md\` describes.`,
      '',
    ],
  );
}
