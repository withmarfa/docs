import { describe, expect, it } from 'vitest';
import { headTitle } from '@withmarfa/docs-kit';
import { site } from './shared';
import { operationHeadTitle, source } from './source';

describe('the titles of the docs pages in browser tabs and search results', () => {
  it('give no two pages the same title', () => {
    const seen = new Map<string, string>();
    const repeats: string[] = [];
    for (const page of source.getPages()) {
      const { title } = headTitle(site, {
        title: page.data.title ?? '',
        headTitle: 'headTitle' in page.data ? page.data.headTitle : operationHeadTitle(page),
      });
      const other = seen.get(title);
      if (other) repeats.push(`"${title}": ${other} and ${page.url}`);
      else seen.set(title, page.url);
    }
    expect(repeats).toEqual([]);
  });
});
