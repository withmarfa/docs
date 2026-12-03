// Reads `src/generated/changelog.json` (written by `scripts/sync-changelog.ts`) into the Changelog page's Markdown copy and search rows. Imports nothing from the site so `source.config.ts` can use it.
// Notes shape: a summary sentence, an optional `**Breaking:**` paragraph, `###` parts, a `**Full changelog:**` link.

export const PARTS = ['Server', 'CLI', 'Core', 'TypeScript SDK', 'Swift SDK'] as const;

export interface Release {
  tag: string;
  publishedAt: string;
  url: string;
  body: string;
}

export type Inline =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; children: Inline[] }
  | { type: 'link'; href: string; children: Inline[] };

export type Block =
  | { type: 'paragraph'; inline: Inline[] }
  | { type: 'code'; value: string }
  | { type: 'list'; ordered: boolean; items: ListItem[] };

export interface ListItem {
  inline: Inline[];
  children: Block[];
}

export interface Notes {
  summary: Block[];
  breaking: Block[];
  parts: { name: string; blocks: Block[] }[];
  fullChangelog: string | null;
}

const TOKEN = /`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|(https?:\/\/[^\s<>)]*[^\s<>).,;:!?])/g;

export function parseInline(text: string): Inline[] {
  const nodes: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(TOKEN)) {
    if (match.index > last) nodes.push({ type: 'text', value: text.slice(last, match.index) });
    if (match[1] !== undefined) nodes.push({ type: 'code', value: match[1] });
    else if (match[2] !== undefined) nodes.push({ type: 'strong', children: parseInline(match[2]) });
    else if (match[3] !== undefined) nodes.push({ type: 'link', href: match[4], children: parseInline(match[3]) });
    else nodes.push({ type: 'link', href: match[5], children: [{ type: 'text', value: match[5] }] });
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push({ type: 'text', value: text.slice(last) });
  return nodes;
}

export function plainText(nodes: Inline[]): string {
  return nodes.map((node) => (node.type === 'text' || node.type === 'code' ? node.value : plainText(node.children))).join('');
}

const BULLET = /^(\s*)([-*+]|\d+\.)\s+(.*)$/;
const FENCE = /^\s*(`{3,}|~{3,})/;

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

function parseList(lines: string[], start: number): [Block, number] {
  const base = indentOf(lines[start]);
  const ordered = /^\s*\d+\./.test(lines[start]);
  const items: ListItem[] = [];
  let i = start;
  while (i < lines.length) {
    const match = BULLET.exec(lines[i]);
    if (!match || indentOf(lines[i]) !== base) break;
    let text = match[3].trim();
    i++;
    while (i < lines.length && lines[i].trim() !== '' && !BULLET.test(lines[i]) && !FENCE.test(lines[i]) && indentOf(lines[i]) > base) {
      text += ` ${lines[i].trim()}`;
      i++;
    }
    const item: ListItem = { inline: parseInline(text), children: [] };
    while (i < lines.length && BULLET.test(lines[i]) && indentOf(lines[i]) > base) {
      const [nested, next] = parseList(lines, i);
      item.children.push(nested);
      i = next;
    }
    items.push(item);
    let peek = i;
    while (peek < lines.length && lines[peek].trim() === '') peek++;
    if (peek < lines.length && BULLET.test(lines[peek]) && indentOf(lines[peek]) === base) i = peek;
  }
  return [{ type: 'list', ordered, items }, i];
}

export function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') {
      i++;
      continue;
    }
    const fence = FENCE.exec(line);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !(FENCE.exec(lines[i])?.[1][0] === fence[1][0] && lines[i].trim().length >= fence[1].length)) {
        code.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ type: 'code', value: code.join('\n') });
      continue;
    }
    if (BULLET.test(line)) {
      const [list, next] = parseList(lines, i);
      blocks.push(list);
      i = next;
      continue;
    }
    const paragraph: string[] = [];
    while (i < lines.length && lines[i].trim() !== '' && !BULLET.test(lines[i]) && !FENCE.test(lines[i])) {
      paragraph.push(lines[i].trim().replace(/^#{4,6}\s+(.*?)\s*#*$/, '**$1**'));
      i++;
    }
    blocks.push({ type: 'paragraph', inline: parseInline(paragraph.join(' ')) });
  }
  return blocks;
}

const HEADING = /^#{2,3}\s+(.+?)\s*#*\s*$/;
// GitHub's generated notes write either form.
const FULL_CHANGELOG = /^\*\*Full changelog:?\*\*:?\s*(?:\[[^\]]*\]\((\S+)\)|(\S+))\s*$/i;
const BREAKING_LINE = /^\s*\*\*breaking:?\*\*/i;

function isBreaking(block: Block): boolean {
  if (block.type !== 'paragraph') return false;
  const [first] = block.inline;
  return first?.type === 'strong' && /^breaking:?$/i.test(plainText(first.children).trim());
}

export function parseNotes(body: string): Notes {
  const sections: { name: string | null; lines: string[] }[] = [{ name: null, lines: [] }];
  let fullChangelog: string | null = null;
  let fence: string | null = null;
  for (const line of body.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')) {
    const marker = FENCE.exec(line)?.[1][0] ?? null;
    if (fence === null && marker) fence = marker;
    else if (fence !== null && marker === fence) fence = null;
    const heading = fence === null && marker === null ? HEADING.exec(line) : null;
    const link = fence === null && marker === null ? FULL_CHANGELOG.exec(line.trim()) : null;
    if (heading) sections.push({ name: plainText(parseInline(heading[1])).trim(), lines: [] });
    else if (link) fullChangelog = link[1] ?? link[2];
    else {
      const lines = sections[sections.length - 1].lines;
      // A Breaking line that follows the summary with no blank line between is still its own paragraph.
      if (sections.length === 1 && fence === null && marker === null && BREAKING_LINE.test(line) && lines.length > 0 && lines[lines.length - 1].trim() !== '') lines.push('');
      lines.push(line);
    }
  }

  const lead = parseBlocks(sections[0].lines);
  const at = lead.findIndex(isBreaking);
  return {
    summary: at === -1 ? lead : lead.slice(0, at),
    breaking: at === -1 ? [] : lead.slice(at),
    parts: sections.slice(1).map(({ name, lines }) => ({ name: name ?? '', blocks: parseBlocks(lines) })),
    fullChangelog,
  };
}

export function partsOf(notes: Notes[]): string[] {
  const names = new Set(notes.flatMap((n) => n.parts.map((part) => part.name)));
  const known = PARTS.filter((name) => names.has(name));
  return [...known, ...[...names].filter((name) => !(PARTS as readonly string[]).includes(name))];
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

// The id Fumadocs makes of the same text: `v0.0.51` becomes `v0051`.
export function headingId(tag: string): string {
  return tag.toLowerCase().replace(/[^a-z0-9_ -]/g, '').replace(/ /g, '-');
}

export function releaseToc(releases: Release[]): { title: string; url: string; depth: number }[] {
  return releases.map((release) => ({ title: release.tag, url: `#${headingId(release.tag)}`, depth: 2 }));
}

// Only a heading above level 3 moves down, so no notes heading outranks the release's own.
export function changelogMarkdown(releases: Release[]): string {
  return releases
    .map((release) => {
      let fence: string | null = null;
      const body = release.body
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => {
          const marker = FENCE.exec(line)?.[1][0] ?? null;
          if (fence === null && marker) fence = marker;
          else if (fence !== null && marker === fence) fence = null;
          return fence === null && marker === null ? line.replace(/^#{1,2}(?=\s)/, '###') : line;
        })
        .join('\n')
        .trim();
      const head = `## ${release.tag}\n\nReleased ${formatDate(release.publishedAt)}. [${release.tag} on GitHub](${release.url})`;
      return body ? `${head}\n\n${body}` : head;
    })
    .join('\n\n');
}

// A code span is matched as a whole, so a link written inside one stays as written,
// while a link whose text holds one is still matched as a link.
const DOCS_LINK_OR_CODE = /\[((?:`[^`]*`|[^\]`])*)\]\(https:\/\/docs\.marfa\.so(\/[^\s)]*)\)|`[^`]*`/g;

// Older notes link removed pages; the page shows such a link as its text, so the Markdown copy does too.
export function unlinkMissingPages(markdown: string, pages: ReadonlySet<string>): string {
  let fence: string | null = null;
  return markdown
    .split('\n')
    .map((line) => {
      const marker = FENCE.exec(line)?.[1][0] ?? null;
      if (fence === null && marker) {
        fence = marker;
        return line;
      }
      if (fence !== null) {
        if (marker === fence) fence = null;
        return line;
      }
      return line.replace(DOCS_LINK_OR_CODE, (match, text: string | undefined, path: string | undefined) => {
        if (path === undefined) return match;
        const page = path.replace(/[#?].*$/, '').replace(/(.)\/$/, '$1');
        return pages.has(page) ? match : (text as string);
      });
    })
    .join('\n');
}

export interface IndexRow {
  heading: string;
  content: string;
}

function itemTexts(items: ListItem[]): string[] {
  return items.flatMap((item) => [plainText(item.inline), ...item.children.flatMap(blockTexts)]);
}

function blockTexts(block: Block): string[] {
  switch (block.type) {
    case 'paragraph':
      return [plainText(block.inline)];
    case 'code':
      return [block.value];
    case 'list':
      return itemTexts(block.items);
  }
}

// The page draws its releases from data, so its MDX has nothing to index.
export function releaseRows(releases: Release[]): IndexRow[] {
  return releases.flatMap((release) => {
    const heading = headingId(release.tag);
    const notes = parseNotes(release.body);
    const rows = [
      `${release.tag}, released ${formatDate(release.publishedAt)}`,
      ...[...notes.summary, ...notes.breaking].flatMap(blockTexts),
      ...notes.parts.flatMap((part) => part.blocks.flatMap(blockTexts).map((text) => `${part.name}: ${text}`)),
    ];
    return rows.filter((content) => content.trim() !== '').map((content) => ({ heading, content }));
  });
}

interface TreeNode {
  type: string;
  name?: string | null;
  children?: TreeNode[];
  data?: object;
}

// Fumadocs indexes each page's MDX text and `<Changelog />` has none. Runs before fumadocs-core 16.15.15's structure step, which reads `data.structuredData` from the stringified node.
export function remarkChangelogIndex(read: () => Release[]) {
  return () => {
    let rows: IndexRow[] | undefined;
    const visit = (node: TreeNode) => {
      if (node.type === 'mdxJsxFlowElement' && node.name === 'Changelog') {
        rows ??= releaseRows(read());
        node.data = { ...node.data, structuredData: { contents: rows } };
      }
      node.children?.forEach(visit);
    };
    return (tree: TreeNode) => visit(tree);
  };
}
