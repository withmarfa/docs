#!/usr/bin/env node
/**
 * Writes `src/generated/changelog.json` from the releases of withmarfa/marfa.
 * `GITHUB_TOKEN` is sent when set.
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Earlier releases are not in the release-notes shape and stay on GitHub.
export const FIRST_VERSION = 'v0.0.81';

const REPOSITORY = 'withmarfa/marfa';
const PAGE_SIZE = 100;
const OUTPUT = fileURLToPath(new URL('../src/generated/changelog.json', import.meta.url));

export interface ChangelogRelease {
  tag: string;
  publishedAt: string;
  url: string;
  body: string;
}

export function parseVersion(tag: string): [number, number, number] | null {
  const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export function compareVersions(a: [number, number, number], b: [number, number, number]): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export function selectReleases(raw: unknown, first: string = FIRST_VERSION): ChangelogRelease[] {
  if (!Array.isArray(raw)) throw new Error('The releases response is not a list.');
  const start = parseVersion(first);
  if (!start) throw new Error(`The first version "${first}" is not a vMAJOR.MINOR.PATCH tag.`);

  const found: { version: [number, number, number]; release: ChangelogRelease }[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const item = entry as Record<string, unknown>;
    if (item.draft === true || item.prerelease === true) continue;
    if (typeof item.tag_name !== 'string') continue;
    const version = parseVersion(item.tag_name);
    if (!version || compareVersions(version, start) < 0) continue;
    if (typeof item.published_at !== 'string' || typeof item.html_url !== 'string') continue;
    found.push({
      version,
      release: {
        tag: item.tag_name,
        publishedAt: item.published_at,
        url: item.html_url,
        body: (typeof item.body === 'string' ? item.body : '').replace(/\r\n?/g, '\n').trim(),
      },
    });
  }
  return found.sort((a, b) => compareVersions(b.version, a.version)).map(({ release }) => release);
}

export async function fetchReleases(fetchPage: typeof fetch = fetch, token = process.env.GITHUB_TOKEN): Promise<unknown[]> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'marfa-docs-sync-changelog',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const all: unknown[] = [];
  for (let page = 1; ; page++) {
    const url = `https://api.github.com/repos/${REPOSITORY}/releases?per_page=${PAGE_SIZE}&page=${page}`;
    const response = await fetchPage(url, { headers });
    if (!response.ok) {
      throw new Error(`GET ${url} answered ${response.status} ${response.statusText}.`);
    }
    const body: unknown = await response.json();
    if (!Array.isArray(body)) throw new Error(`GET ${url} did not answer a list.`);
    all.push(...body);
    if (body.length < PAGE_SIZE) return all;
  }
}

async function main(): Promise<number> {
  const releases = selectReleases(await fetchReleases());
  writeFileSync(OUTPUT, `${JSON.stringify(releases, null, 2)}\n`);
  process.stdout.write(
    `Wrote ${releases.length} release${releases.length === 1 ? '' : 's'} from ${FIRST_VERSION} on to src/generated/changelog.json.\n`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    },
  );
}
