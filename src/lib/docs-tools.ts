
import { createSearch, pathToSlugs, type SearchPage } from '@withmarfa/docs-kit/server';
import { source, getLLMText, findPage } from '@/lib/source';
import pageLimits from '@/lib/page-limits.json';

export { DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT, pathToSlugs } from '@withmarfa/docs-kit/server';

// The changelog repeats every term, so it ranks after an equally matching page.
const CHANGELOG_URL = '/changelog';

// A bare `release` is not a changelog question: a held write has a release verdict.
const ASKS_ABOUT_A_RELEASE =
  /\b(?:changelog|releases|release\s+notes?|latest\s+release|what(?:['\u2019]?s|\s+is)\s+new|what\s+changed|breaking|v?\d+\.\d+\.\d+)\b/i;

export function asksAboutARelease(query: string): boolean {
  return ASKS_ABOUT_A_RELEASE.test(query);
}

const KIND_WEIGHTS = { guide: 6, build: 2.5, reference: 0, operation: -3 };

function kindOf(page: SearchPage): keyof typeof KIND_WEIGHTS {
  // A generated operation page has no written body.
  if (!('getText' in page.data)) return 'operation';
  const folder = page.path.split('/')[0];
  // The Glossary and the Changelog are lookups, so they rank with the Reference; the rest of Home reads as guides.
  if (page.url === '/glossary' || page.url === '/changelog') return 'reference';
  if (folder === '(home)' || folder === 'use' || folder === 'run') return 'guide';
  return folder === 'build' ? 'build' : 'reference';
}

function isConcept(page: SearchPage): boolean {
  if ((page.path.split('/').pop() ?? '').startsWith('fix-')) return false;
  const declared = (page.data as { kind?: string }).kind;
  const pages: Record<string, object> = pageLimits.pages;
  const folders: Record<string, object> = pageLimits.folders;
  const kindIn = (entry: object | undefined) => (entry && 'kind' in entry ? entry.kind : undefined);
  const folder = Object.keys(folders)
    .filter((candidate) => page.path.startsWith(`${candidate}/`))
    .sort((a, b) => b.length - a.length)[0];
  return (declared ?? kindIn(pages[page.path]) ?? kindIn(folder ? folders[folder] : undefined)) === 'concept';
}

// Shares `searchServer` with `/api/search`, so one cold start builds one index.
export const { searchServer, createSearchServer, searchDocs, warm } = createSearch(source, {
  kindOf,
  kindWeights: KIND_WEIGHTS,
  isConcept,
  lastResort: { url: CHANGELOG_URL, asked: asksAboutARelease },
});

export async function fetchDocsPage(path: string): Promise<string | null> {
  const page = findPage(pathToSlugs(path));
  return page ? getLLMText(page) : null;
}

export interface PageHeading {
  level: number;
  text: string;
  // The `[#id]` Fumadocs writes after a heading, or `null` when it wrote none.
  id: string | null;
}

interface HeadingLine extends PageHeading {
  line: number;
}

const HEADING_LINE = /^ {0,3}(#{1,6})[ \t]+(.*?)[ \t]*$/;
const HEADING_ID = /[ \t]*\[#([^\]\s]+)\]$/;
const CODE_FENCE = /^ {0,3}(`{3,}|~{3,})/;

// Skips lines inside a fenced code block, where a shell comment looks like a heading; the first line is the title `getLLMText` adds.
function scanHeadings(markdown: string): { lines: string[]; headings: HeadingLine[] } {
  const lines = markdown.split('\n');
  const headings: HeadingLine[] = [];
  let fence: string | null = null;
  lines.forEach((line, index) => {
    const opening = CODE_FENCE.exec(line)?.[1];
    if (fence) {
      if (opening && opening[0] === fence[0] && opening.length >= fence.length && line.trim() === opening) fence = null;
      return;
    }
    if (opening) {
      fence = opening;
      return;
    }
    if (index === 0) return;
    const match = HEADING_LINE.exec(line);
    if (!match) return;
    const idMatch = HEADING_ID.exec(match[2]);
    headings.push({
      level: match[1].length,
      text: idMatch ? match[2].slice(0, idMatch.index) : match[2],
      id: idMatch ? idMatch[1] : null,
      line: index,
    });
  });
  return { lines, headings };
}

export function listHeadings(markdown: string): PageHeading[] {
  return scanHeadings(markdown).headings.map(({ level, text, id }) => ({ level, text, id }));
}

function normalizeHeading(text: string): string {
  return text.replace(/^#+\s*/, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

// Named by text (case ignored) or by id, which tells apart equal texts; the first of equal texts wins.
export function extractSection(markdown: string, section: string): string | null {
  const wanted = normalizeHeading(section);
  if (!wanted) return null;
  const { lines, headings } = scanHeadings(markdown);
  const at = headings.findIndex((h) => normalizeHeading(h.text) === wanted || h.id?.toLowerCase() === wanted);
  if (at === -1) return null;
  const start = headings[at];
  const next = headings.slice(at + 1).find((h) => h.level <= start.level);
  return lines.slice(start.line, next ? next.line : lines.length).join('\n').trimEnd();
}

export type SectionResult =
  | { status: 'ok'; markdown: string }
  | { status: 'page_not_found' }
  | { status: 'section_not_found'; headings: PageHeading[] };

export async function fetchDocsSection(path: string, section: string): Promise<SectionResult> {
  const markdown = await fetchDocsPage(path);
  if (markdown === null) return { status: 'page_not_found' };
  const found = extractSection(markdown, section);
  return found === null ? { status: 'section_not_found', headings: listHeadings(markdown) } : { status: 'ok', markdown: found };
}

export function listTopics() {
  const pages = source.getPages().map((p) => ({
    title: p.data.title,
    url: p.url,
    description: p.data.description ?? null,
    breadcrumbs: p.url.split('/').filter(Boolean),
  }));
  return { pages };
}
