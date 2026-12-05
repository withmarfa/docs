import { describe, expect, it } from 'vitest';
import { searchRecords } from './search-records';

const row = (table: string, header: string, cells: string) => ({
  heading: 'words',
  table,
  content: `| ${header} |\n| --- | --- |\n| ${cells} |`,
});

describe('searchRecords', () => {
  it('writes each table cell as a record and each header once', () => {
    const data = {
      headings: [{ id: 'words', content: 'Words' }],
      contents: [{ heading: 'words', content: 'Intro.' }, row('table-0', 'Word | Means', 'item | A record'), row('table-0', 'Word | Means', 'type | What an item is')],
    };
    expect(searchRecords(data).contents.map((record) => record.content)).toEqual(['Intro.', 'Word', 'Means', 'item', 'A record', 'type', 'What an item is']);
  });

  it('keeps an escaped pipe inside its cell', () => {
    const data = { headings: [], contents: [row('table-0', 'Op | Means', '`a \\| b` | Either')] };
    expect(searchRecords(data).contents.map((record) => record.content)).toEqual(['Op', 'Means', '`a | b`', 'Either']);
  });

  it('keeps the heading and table of each cell', () => {
    const data = { headings: [], contents: [row('table-3', 'A | B', 'x | y')] };
    expect(searchRecords(data).contents.every((record) => record.heading === 'words' && record.table === 'table-3')).toBe(true);
  });
});
