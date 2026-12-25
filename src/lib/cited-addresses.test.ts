import path from 'node:path';
import { describe, expect, it } from 'vitest';
import redirects from './address-redirects.json';
import cited from './cited-addresses.json';
import { citedAddressProblems, routeAddresses, type Facts } from './cited-addresses';
import { source } from './source';

const ROOT = path.resolve(__dirname, '../..');

// A page's headings come from loading it, and an operation page has nothing to load.
async function headingIds(page: ReturnType<typeof source.getPages>[number]): Promise<string[]> {
  const data = page.data as { load?: () => Promise<{ toc?: { url: string }[] }> };
  return ((await data.load?.())?.toc ?? []).map((item) => item.url.replace(/^#/, ''));
}

const pages = new Map(await Promise.all(source.getPages().map(async (page) => [page.url, await headingIds(page)] as const)));
const routes = routeAddresses(path.join(ROOT, 'src/routes'), path.join(ROOT, 'public'));

describe('the addresses that released programs print', () => {
  it('reads the pages, their headings and the routes it checks against', () => {
    expect(pages.has('/run/settings'), 'witness: the pages are read').toBe(true);
    expect(pages.get('/reference/filter-expressions'), 'witness: a page\'s headings are read').toContain('conditions');
    expect(pages.get('/catalog/items'), 'witness: a heading an included file brings is read').toContain('fields-every-item-has');
    for (const route of ['/llms.txt', '/mcp', '/api/docs/search', '/api/docs/topics', '/docs-map.md', '/version.json', '/favicon.svg']) {
      expect(routes.has(route), `witness: ${route} is a route or a public file`).toBe(true);
    }
    expect(routes.has('/quickstart')).toBe(false);
  });

  it('are each a page, a route or a redirect to a page, and each heading they name is on the page', () => {
    expect(citedAddressProblems({ cited, redirects, pages, routes })).toEqual([]);
  });

  it('are listed in order and once, so a sync that finds nothing new changes nothing', () => {
    expect(cited, 'src/lib/cited-addresses.json must be sorted and hold no repeat: run scripts/sync-from-marfa.sh, or sort it by hand').toEqual(
      [...new Set(cited)].sort(),
    );
    expect(Object.keys(redirects), 'src/lib/address-redirects.json must be sorted by address').toEqual(Object.keys(redirects).sort());
  });
});

describe('the check on the addresses', () => {
  const good: Facts = {
    cited: ['/build/files', '/guides/settings', '/guides/upgrade#steps', '/llms.txt', '/reference/filter-expressions#conditions'],
    redirects: { '/guides/settings': '/run/settings', '/guides/upgrade': '/run/upgrade' },
    pages: new Map([
      ['/build/files', []],
      ['/reference/filter-expressions', ['conditions', 'limits']],
      ['/run/settings', []],
      ['/run/upgrade', ['steps']],
    ]),
    routes: new Set(['/llms.txt']),
  };
  const problems = (change: Partial<Facts>) => citedAddressProblems({ ...good, ...change });
  const listed = (...entries: string[]) => problems({ cited: entries, redirects: {} });

  it('passes a page, a route, a redirect, and a heading the page has, also through a redirect', () => {
    expect(problems({})).toEqual([]);
  });

  it('accepts the .md copy of a page, and refuses nothing a route answers', () => {
    expect(listed('/build/files.md', '/llms.txt')).toEqual([]);
  });

  it('fires on an address with no page, no route and no redirect', () => {
    expect(problems({ cited: [...good.cited, '/get-started/files'] })).toEqual([
      '/get-started/files: a released Marfa program prints this address, but no page, route or redirect answers it. If its page is not merged yet, merge the page first. If the page moved or was removed, add an entry in src/lib/address-redirects.json that sends the address to the page that replaced it, or to the nearest page that covers it. Keep it in src/lib/cited-addresses.json either way, because released programs keep printing it.',
    ]);
  });

  it('fires when a page is removed or renamed', () => {
    const renamed = new Map(good.pages);
    renamed.delete('/build/files');
    expect(problems({ pages: renamed })).toEqual([
      '/build/files: a released Marfa program prints this address, but no page, route or redirect answers it. If its page is not merged yet, merge the page first. If the page moved or was removed, add an entry in src/lib/address-redirects.json that sends the address to the page that replaced it, or to the nearest page that covers it. Keep it in src/lib/cited-addresses.json either way, because released programs keep printing it.',
    ]);
  });

  it('fires when a redirect goes to something that is not a page', () => {
    expect(problems({ redirects: { ...good.redirects, '/guides/settings': '/run/no-such-page' } })).toEqual([
      'src/lib/address-redirects.json: /guides/settings goes to /run/no-such-page, which is not a page. Send it to the page that replaced /guides/settings, written as that page\'s address with no query or #heading.',
    ]);
    expect(problems({ redirects: { ...good.redirects, '/guides/settings': '/llms.txt' } })).toHaveLength(1);
    expect(problems({ redirects: { ...good.redirects, '/guides/settings': '/run/settings#start' } })).toHaveLength(1);
  });

  it('fires when a redirect goes to the landing page', () => {
    const landing = new Map(good.pages).set('/', []);
    expect(problems({ pages: landing, redirects: { ...good.redirects, '/guides/settings': '/' } })).toEqual([
      'src/lib/address-redirects.json: /guides/settings goes to /, the landing page, but the redirect adds .md for a Markdown copy, and the landing page\'s copy is /index.md. Send it to the page that replaced /guides/settings, or to the nearest page that covers it.',
    ]);
  });

  it('fires when the old address of a redirect is a page again', () => {
    const back = new Map(good.pages).set('/guides/settings', []);
    expect(problems({ pages: back })).toEqual([
      'src/lib/address-redirects.json: /guides/settings is a page again, so its redirect would hide it. Remove the redirect; keep /guides/settings in src/lib/cited-addresses.json.',
    ]);
  });

  it('fires when a listed heading is not on the page', () => {
    expect(listed('/reference/filter-expressions#joins')).toEqual([
      '/reference/filter-expressions#joins: a released Marfa program prints this address, but /reference/filter-expressions has no heading with the id "joins" (its headings are conditions, limits). Put the heading back, or give another heading that id by writing [#joins] after its text.',
    ]);
  });

  it('fires when a heading is not on the page a redirect leads to', () => {
    expect(problems({ cited: ['/guides/settings', '/guides/upgrade#backup'] })).toEqual([
      '/guides/upgrade#backup: a released Marfa program prints this address, but /run/upgrade has no heading with the id "backup" (its headings are steps). Put the heading back, or give another heading that id by writing [#backup] after its text.',
    ]);
  });

  it('fires when a heading is named on a page with none, and on a route', () => {
    expect(listed('/build/files#upload')).toEqual([
      '/build/files#upload: a released Marfa program prints this address, but /build/files has no heading with the id "upload" (it has none). Put the heading back, or give another heading that id by writing [#upload] after its text.',
    ]);
    expect(listed('/llms.txt#top')).toHaveLength(1);
  });

  it('fires on a redirect for an address that no released program prints', () => {
    expect(problems({ redirects: { ...good.redirects, '/old/page': '/run/settings' } })).toEqual([
      'src/lib/address-redirects.json: /old/page is not in src/lib/cited-addresses.json. A page that moved gets a redirect only when a released program prints its address: add the address there, or remove this redirect.',
    ]);
  });

  it.each(['build/files', '/build/files/', '/build/files?x=1', 'https://docs.marfa.so/build/files', '/', '', '/build files', '/#top'])(
    'fires on %j, which is not an address',
    (entry) => {
      expect(listed(entry)).toEqual([
        `src/lib/cited-addresses.json: "${entry}" is not an address. Write a path that starts with / and has no host, query or trailing slash, then an optional #heading, such as /run/settings.`,
      ]);
    },
  );

  it.each(['guides/settings', '/guides/settings/', '/guides/settings.md', '/guides/settings#top', '/guides/settings?x=1'])(
    'fires on the redirect from %j, which the Worker could never match',
    (from) => {
      expect(problems({ redirects: { [from]: '/run/settings' } })).toContain(
        `src/lib/address-redirects.json: "${from}" is not an address to redirect. Write a path that starts with / and has no .md ending, query, #heading or trailing slash.`,
      );
    },
  );

  it('does not read an inherited property as a redirect', () => {
    expect(listed('/constructor')).toHaveLength(1);
  });
});
