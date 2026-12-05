interface SearchRecord {
  heading?: string;
  content: string;
  table?: string;
}

interface StructuredData {
  headings: { id: string; content: string }[];
  contents: SearchRecord[];
}

const SEPARATOR = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/;

function cellsOf(row: string): string[] {
  return row
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, '|').trim())
    .filter(Boolean);
}

// fumadocs-core 16.19.11 writes each table row as a small Markdown table under its header row; one record per cell, with each header once, is what the search index ranks on.
export function searchRecords(data: StructuredData): StructuredData {
  const seenHeaders = new Set<string>();
  const contents = data.contents.flatMap((record) => {
    if (record.table === undefined) return [record];
    const [header, , ...rows] = record.content.split('\n');
    const cells = [...(seenHeaders.has(record.table) ? [] : cellsOf(header)), ...rows.filter((row) => !SEPARATOR.test(row)).flatMap(cellsOf)];
    seenHeaders.add(record.table);
    return cells.map((content) => ({ heading: record.heading, content, table: record.table }));
  });
  return { headings: data.headings, contents };
}

interface Tree {
  children?: Tree[];
}

interface File {
  data: { structuredData?: StructuredData; 'mdx-export'?: { name: string; value: unknown }[] };
}

export const remarkSearchRecords = () => (_tree: Tree, file: File) => {
  if (!file.data.structuredData) return;
  (file.data['mdx-export'] ??= []).push({ name: 'structuredData', value: searchRecords(file.data.structuredData) });
};
