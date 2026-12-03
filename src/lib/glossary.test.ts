// `glossary-sources.json` names each page word's GLOSSARY.md entry and a fingerprint of both definitions when last read side by side; a change to either fails until both are read again and the fingerprint renewed.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import sources from './glossary-sources.json';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const PAGE = path.join(ROOT, 'content/docs/(home)/glossary.mdx');
const GLOSSARY = path.join(ROOT, 'src/generated/GLOSSARY.md');

type Source = { glossary: string; reviewed: string } | { glossary: null; reason: string };

const entries = sources.terms as Record<string, Source>;

function rows(text: string, pattern: RegExp): Map<string, string> {
  const found = new Map<string, string>();
  for (const line of text.split('\n')) {
    const match = pattern.exec(line);
    if (match) found.set(match[1].replaceAll('`', ''), match[2].replace(/\s+/g, ' ').trim());
  }
  return found;
}

function glossaryRows(): Map<string, string> {
  const text = readFileSync(GLOSSARY, 'utf8');
  const words = text.slice(text.indexOf('## The words'), text.indexOf('## Banned'));
  return rows(words, /^- \*\*(.+?)\*\*: (.+)$/);
}

function pageRows(): Map<string, string> {
  return rows(readFileSync(PAGE, 'utf8'), /^\| \[?\*\*(.+?)\*\*(?:\]\([^)]*\))? \| (.+) \|$/);
}

export function fingerprint(glossary: string, page: string): string {
  return createHash('sha256').update(`${glossary}\n${page}`).digest('hex').slice(0, 12);
}

describe('the Glossary page', () => {
  const glossary = glossaryRows();
  const page = pageRows();

  it('reads both lists', () => {
    expect(glossary.size).toBeGreaterThan(50);
    expect(page.size).toBeGreaterThan(40);
  });

  it('names a source for every word, and only for words on the page', () => {
    expect(Object.keys(entries).sort()).toEqual([...page.keys()].sort());
  });

  for (const [word, meaning] of page) {
    const source = entries[word];
    if (!source) continue;

    if (source.glossary === null) {
      it(`gives a reason that ${word} has no GLOSSARY.md entry`, () => {
        expect(glossary.has(word), `GLOSSARY.md now has an entry for ${word}; name it`).toBe(false);
        expect(source.reason.length).toBeGreaterThan(0);
      });
      continue;
    }

    it(`agrees with GLOSSARY.md on ${word}`, () => {
      const settled = glossary.get(source.glossary);
      expect(settled, `GLOSSARY.md has no entry for ${source.glossary}`).toBeDefined();
      const now = fingerprint(settled!, meaning);
      expect(
        now,
        [
          `The page's definition of ${word}, or GLOSSARY.md's of ${source.glossary}, changed since they were last compared.`,
          `GLOSSARY.md: ${settled}`,
          `The page: ${meaning}`,
          `If the page already agrees, set its "reviewed" to "${now}" in src/lib/glossary-sources.json. If you change the page, run this test again and set the fingerprint it then gives.`,
        ].join('\n'),
      ).toBe(source.reviewed);
    });
  }
});
