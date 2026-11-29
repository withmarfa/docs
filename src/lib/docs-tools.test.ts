import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEARCH_LIMIT,
  MAX_SEARCH_LIMIT,
  extractSection,
  fetchDocsPage,
  fetchDocsSection,
  listHeadings,
  listTopics,
  pathToSlugs,
  searchDocs,
} from './docs-tools';
import { MAX_SNIPPETS_PER_PAGE } from '@withmarfa/docs-kit/server';

describe('searchDocs', () => {
  it('folds a page and its matching fragments into one hit', async () => {
    const { hits } = await searchDocs('housekeeping');
    expect(hits.length).toBeGreaterThan(0);

    const urls = hits.map((h) => h.url);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.filter((u) => u === '/run/check-health')).toHaveLength(1);
    for (const hit of hits) {
      expect(hit.url).not.toContain('#');
      expect(hit.snippets.length).toBeLessThanOrEqual(MAX_SNIPPETS_PER_PAGE);
    }

    const page = hits.find((h) => h.url === '/run/check-health')!;
    expect(page.title).toBe("Check an instance's health");
    expect(page.snippets.length).toBeGreaterThan(0);
  });

  it('returns plain text, with no highlight markup in titles or snippets', async () => {
    for (const query of ['housekeeping', 'the', 'item version']) {
      const { hits } = await searchDocs(query, 20);
      for (const text of hits.flatMap((h) => [h.title, ...h.snippets])) {
        expect(text, query).not.toMatch(/<\/?mark>/);
      }
    }
  });

  it('never repeats a snippet within a hit', async () => {
    const { hits } = await searchDocs('housekeeping', 20);
    for (const hit of hits) expect(new Set(hit.snippets).size, hit.url).toBe(hit.snippets.length);
  });

  it('counts pages, not rows, against the limit', async () => {
    for (const limit of [1, 2, 3, 5, 10]) {
      const { hits } = await searchDocs('the', limit);
      expect(hits.length, `limit ${limit}`).toBe(limit);
    }
  });

  it('defaults to ten pages and never exceeds the ceiling', async () => {
    expect((await searchDocs('the')).hits.length).toBeLessThanOrEqual(DEFAULT_SEARCH_LIMIT);
    expect((await searchDocs('the', 1000)).hits.length).toBeLessThanOrEqual(MAX_SEARCH_LIMIT);
  });

  it('returns no hits for an empty or blank query', async () => {
    expect(await searchDocs('')).toEqual({ hits: [] });
    expect(await searchDocs('   ')).toEqual({ hits: [] });
  });

  it('returns no hits for a query that matches nothing', async () => {
    expect(await searchDocs('zxqvjkwpl')).toEqual({ hits: [] });
  });
});

describe('pathToSlugs', () => {
  it.each([
    ['/x/y', ['x', 'y']],
    ['x/y', ['x', 'y']],
    ['https://docs.marfa.so/x/y', ['x', 'y']],
    ['https://docs.marfa.so/x/y.md?z=1#top', ['x', 'y']],
    ['/x/y.md', ['x', 'y']],
    ['/x/y/', ['x', 'y']],
    ['/docs/x/y', ['docs', 'x', 'y']],
    ['/docs-x/y', ['docs-x', 'y']],
    ['  /x/y  ', ['x', 'y']],
    ['/', []],
    ['', []],
  ])('reads %j as %j', (input, slugs) => {
    expect(pathToSlugs(input)).toEqual(slugs);
  });
});

describe('fetchDocsPage', () => {
  it('returns the Markdown of a page, whichever way the path is written', async () => {
    const page = await fetchDocsPage('/run/check-health');
    expect(page).not.toBeNull();
    expect(page).toMatch(/^# Check an instance's health \(\/run\/check-health\)\n/);
    expect(page).toContain('housekeeping jobs');

    for (const form of ['run/check-health', '/run/check-health.md', '/run/check-health/']) {
      expect(await fetchDocsPage(form), form).toBe(page);
    }
  });

  it('returns null for a page that does not exist', async () => {
    expect(await fetchDocsPage('/definitely/not/a/page')).toBeNull();
  });

  it('serves each page under its tab, and nothing at an unknown path', async () => {
    const page = await fetchDocsPage('/build/files');
    expect(page).toMatch(/^# Files \(\/build\/files\)\n/);
    expect(await fetchDocsPage('/')).toMatch(/^# What Marfa is \(\/\)\n/);
    expect(await fetchDocsPage('/index.md')).toMatch(/^# What Marfa is \(\/\)\n/);
    expect(await fetchDocsPage('/overview')).toBeNull();
    expect(await fetchDocsPage('/introduction')).toBeNull();
    expect(await fetchDocsPage('/reference/cli')).toContain('marfa items list');
    expect(await fetchDocsPage('/reference/typescript-sdk')).toMatch(/^# TypeScript SDK \(\/reference\/typescript-sdk\)\n/);
    // A command keeps its output, and code tabs keep their examples under each tab's label.
    const quickstart = await fetchDocsPage('/quickstart');
    expect(quickstart).toContain('marfa items add ~/Downloads/receipt.pdf');
    expect(quickstart).toContain('Output:');
    // A figure that shows a flow keeps its label as a line of its own.
    expect(await fetchDocsPage('/how-marfa-works')).toContain('Figure: Your instance holds the library, the feed and the bin.');
    expect(await fetchDocsPage('/build/write-safely')).toContain('**TypeScript**');
    expect(await fetchDocsPage('/cli-reference')).toBeNull();
    expect(await fetchDocsPage('/reference/cli/items')).toBeNull();
    expect(await fetchDocsPage('/typescript-client')).toBeNull();
    expect(await fetchDocsPage('/build/docs-mcp-server')).toBeNull();
    expect(await fetchDocsPage('/get-started/files')).toBeNull();
    expect(await fetchDocsPage('/tools/marfa-command')).toBeNull();
  });

  it('finds a page by a name that is only its last segment, when one page ends in it', async () => {
    const page = await fetchDocsPage('/connect-your-agent');
    expect(page).not.toBeNull();
    for (const name of ['connect-your-agent', '/connect-your-agent.md', 'cli', 'quickstart']) {
      expect(await fetchDocsPage(name), name).not.toBeNull();
    }
    expect(await fetchDocsPage('connect-your-agent')).toBe(page);
    expect(await fetchDocsPage('cli')).toBe(await fetchDocsPage('/reference/cli'));
  });

  it.each([
    ['quickstart', '/quickstart'],
    ['connect-your-agent', '/connect-your-agent'],
    ['how-marfa-works', '/how-marfa-works'],
    ['typescript-sdk', '/reference/typescript-sdk'],
    ['swift-sdk', '/reference/swift-sdk'],
    ['cli', '/reference/cli'],
    ['folder-rules', '/reference/folder-rules'],
    ['folder-sync-status', '/reference/folder-sync-status'],
    ['marfa-mcp-server', '/reference/marfa-mcp-server'],
    ['docs-mcp-server', '/reference/docs-mcp-server'],
    ['errors', '/reference/errors'],
  ])('keeps the name %s reading the page at %s', async (name, url) => {
    const page = await fetchDocsPage(url);
    expect(page, url).not.toBeNull();
    expect(await fetchDocsPage(name)).toBe(page);
  });

  it('prefers the page nearest the root, and finds none where two tie or the path is longer', async () => {
    const urls = listTopics().pages.map((p) => p.url);
    // Witness: `cli` ends two addresses, at different depths.
    expect(urls.filter((url) => url.endsWith('/cli')).length).toBeGreaterThan(1);
    expect(await fetchDocsPage('cli')).toBe(await fetchDocsPage('/reference/cli'));

    const ends = new Map<string, string[]>();
    for (const url of urls) {
      const last = url.split('/').filter(Boolean).at(-1);
      if (last) ends.set(last, [...(ends.get(last) ?? []), url]);
    }
    const tied = [...ends].filter(([name, list]) => {
      const depth = Math.min(...list.map((url) => url.split('/').length));
      return list.filter((url) => url.split('/').length === depth).length > 1 && !urls.includes(`/${name}`);
    });
    expect(tied.length, 'witness: two pages tie at one depth').toBeGreaterThan(0);
    for (const [name] of tied) expect(await fetchDocsPage(name), name).toBeNull();
    expect(await fetchDocsPage('start/cli')).toBeNull();
  });

  it('returns every page the topics list, including ones whose names start with docs', async () => {
    const { pages } = listTopics();
    expect(pages.map((p) => p.url)).toContain('/reference/docs-mcp-server');
    expect(pages.map((p) => p.url)).toContain('/reference/marfa-mcp-server');
    for (const { url } of pages) {
      expect(await fetchDocsPage(url), url).not.toBeNull();
    }
  });
});

describe('listTopics', () => {
  it('lists every page with its title, url, description and breadcrumbs', () => {
    const { pages } = listTopics();
    expect(pages.length).toBeGreaterThan(0);
    const housekeeping = pages.find((p) => p.url === '/run/check-health');
    expect(housekeeping).toEqual({
      title: "Check an instance's health",
      url: '/run/check-health',
      description: expect.any(String),
      breadcrumbs: ['run', 'check-health'],
    });
  });
});

const SAMPLE = [
  '# Sample (/sample)',
  '',
  'Lead.',
  '',
  '## First [#first]',
  'First body.',
  '```bash',
  '# a comment, not a heading',
  '## nor this',
  '```',
  '### Nested [#nested]',
  'Nested body.',
  '## Second',
  'Second body.',
  '### Nested [#nested-1]',
  'Other nested body.',
  '## Last [#last]',
  'Last body.',
].join('\n');

describe('listHeadings', () => {
  it('lists the headings below the page title, with level, text and id', () => {
    expect(listHeadings(SAMPLE)).toEqual([
      { level: 2, text: 'First', id: 'first' },
      { level: 3, text: 'Nested', id: 'nested' },
      { level: 2, text: 'Second', id: null },
      { level: 3, text: 'Nested', id: 'nested-1' },
      { level: 2, text: 'Last', id: 'last' },
    ]);
  });

  it('ignores lines that look like headings inside a fenced code block', () => {
    expect(listHeadings(SAMPLE).map((h) => h.text)).not.toContain('nor this');
    expect(listHeadings('# T (/t)\n\n~~~\n## no\n~~~\n## yes')).toEqual([{ level: 2, text: 'yes', id: null }]);
  });

  it('returns nothing for a page with no headings', () => {
    expect(listHeadings('# T (/t)\n\nJust text.')).toEqual([]);
  });
});

describe('extractSection', () => {
  it('returns a heading with everything under it, up to the next heading of its level or higher', () => {
    expect(extractSection(SAMPLE, 'First')).toBe(
      [
        '## First [#first]',
        'First body.',
        '```bash',
        '# a comment, not a heading',
        '## nor this',
        '```',
        '### Nested [#nested]',
        'Nested body.',
      ].join('\n'),
    );
  });

  it('stops a nested section at the next heading of any shallower or equal level', () => {
    expect(extractSection(SAMPLE, 'nested')).toBe('### Nested [#nested]\nNested body.');
    expect(extractSection(SAMPLE, 'Last')).toBe('## Last [#last]\nLast body.');
  });

  it('matches by id, which tells repeated headings apart, and takes the first of a repeated text', () => {
    expect(extractSection(SAMPLE, 'nested-1')).toBe('### Nested [#nested-1]\nOther nested body.');
    expect(extractSection(SAMPLE, '#nested-1')).toBe('### Nested [#nested-1]\nOther nested body.');
    expect(extractSection(SAMPLE, 'Nested')).toBe('### Nested [#nested]\nNested body.');
  });

  it('matches ignoring case, surrounding space and leading hashes', () => {
    for (const q of ['SECOND', ' second ', '## Second']) expect(extractSection(SAMPLE, q), q).toBe('## Second\nSecond body.\n### Nested [#nested-1]\nOther nested body.');
  });

  it('returns null for a heading the page does not have, including the page title and fenced lines', () => {
    for (const q of ['Missing', 'Sample', 'nor this', 'a comment, not a heading', '']) {
      expect(extractSection(SAMPLE, q), q).toBeNull();
    }
  });
});

describe('fetchDocsSection', () => {
  it('returns the section of a real page', async () => {
    const result = await fetchDocsSection('/build/files', 'Who may read a blob');
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.markdown.startsWith('## Who may read a blob')).toBe(true);
    expect(await fetchDocsPage('/build/files')).toContain(result.markdown);
  });

  it('lists the page headings when the section is unknown', async () => {
    const result = await fetchDocsSection('/build/files', 'Nope');
    expect(result.status).toBe('section_not_found');
    if (result.status !== 'section_not_found') return;
    expect(result.headings.map((h) => h.text)).toContain('Who may read a blob');
  });

  it('reports a missing page before it looks for a section', async () => {
    expect(await fetchDocsSection('/definitely/not/a/page', 'Anything')).toEqual({ status: 'page_not_found' });
  });
});
