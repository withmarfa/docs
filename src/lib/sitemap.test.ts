import { describe, expect, it } from 'vitest';
import { buildSitemap } from '@withmarfa/docs-kit/server';
import { siteUrl } from './shared';
import { source } from './source';

const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);

describe('the docs sitemap', () => {
  const urls = locs(buildSitemap(siteUrl, source));

  it('lists every page, written and API reference', () => {
    expect(urls).toHaveLength(source.getPages().length);
    expect(urls).toContain('https://docs.marfa.so/');
    expect(urls).toContain('https://docs.marfa.so/quickstart');
    expect(urls).toContain('https://docs.marfa.so/run/run-on-a-server');
    expect(urls.some((url) => url.startsWith('https://docs.marfa.so/reference/api/'))).toBe(true);
  });

  it('lists only page addresses', () => {
    for (const url of urls.filter((url) => url !== 'https://docs.marfa.so/')) {
      expect(url).not.toMatch(/\/$|\.md$|\.txt$|\/mcp$|version\.json/);
      expect(url.startsWith('https://docs.marfa.so/api/')).toBe(false);
    }
  });
});
