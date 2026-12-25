import { readdirSync } from 'node:fs';
import path from 'node:path';

export const CITED_FILE = 'src/lib/cited-addresses.json';
export const REDIRECTS_FILE = 'src/lib/address-redirects.json';

export type Facts = {
  cited: readonly string[];
  redirects: Readonly<Record<string, string>>;
  pages: ReadonlySet<string>;
  // The ids of a page's headings. Loading a page is slow, so only a page that a listed `#heading` is on is asked for.
  headings: (page: string) => Promise<readonly string[]>;
  // What a Worker route or a file in `public/` answers.
  routes: ReadonlySet<string>;
};

// A path, then an optional `#heading`. The root is not an entry: the landing page always answers it.
const ENTRY = /^(\/[^\s?#]*[^\s?#/])(?:#([^\s#]+))?$/;
const REDIRECT_FROM = /^\/[^\s?#]*[^\s?#/]$/;

const withoutMarkdown = (address: string) => address.replace(/\.md$/, '');

// The problems with the addresses released programs print, each worded for someone who has not seen this check before.
export async function citedAddressProblems({ cited, redirects, pages, headings, routes }: Facts): Promise<string[]> {
  const problems: string[] = [];
  const citedPaths = new Set<string>();

  for (const entry of cited) {
    const match = ENTRY.exec(entry);
    if (!match) {
      problems.push(
        `${CITED_FILE}: "${entry}" is not an address. Write a path that starts with / and has no host, query or trailing slash, then an optional #heading, such as /run/settings.`,
      );
      continue;
    }
    const [, address, heading] = match;
    const page = withoutMarkdown(address);
    citedPaths.add(page);
    const moved = Object.hasOwn(redirects, page) ? redirects[page] : undefined;

    if (!routes.has(address) && !pages.has(page) && moved === undefined) {
      problems.push(
        `${entry}: a released Marfa program prints this address, but no page, route or redirect answers it. If its page is not merged yet, merge the page first. If the page moved or was removed, add an entry in ${REDIRECTS_FILE} that sends the address to the page that replaced it, or to the nearest page that covers it. Keep it in ${CITED_FILE} either way, because released programs keep printing it.`,
      );
      continue;
    }
    if (heading === undefined) continue;

    const shown = pages.has(page) ? page : moved;
    const ids = shown === undefined ? [] : await headings(shown);
    if (!ids.includes(heading)) {
      problems.push(
        `${entry}: a released Marfa program prints this address, but ${shown ?? address} has no heading with the id "${heading}" (${ids.length ? `its headings are ${ids.join(', ')}` : 'it has none'}). Put the heading back, or give another heading that id by writing [#${heading}] after its text.`,
      );
    }
  }

  for (const [from, to] of Object.entries(redirects)) {
    if (!REDIRECT_FROM.test(from) || from.endsWith('.md')) {
      problems.push(
        `${REDIRECTS_FILE}: "${from}" is not an address to redirect. Write a path that starts with / and has no .md ending, query, #heading or trailing slash.`,
      );
      continue;
    }
    if (!citedPaths.has(from)) {
      problems.push(
        `${REDIRECTS_FILE}: ${from} is not in ${CITED_FILE}. A page that moved gets a redirect only when a released program prints its address: add the address there, or remove this redirect.`,
      );
    }
    if (pages.has(from)) {
      problems.push(`${REDIRECTS_FILE}: ${from} is a page again, so its redirect would hide it. Remove the redirect; keep ${from} in ${CITED_FILE}.`);
    }
    if (to === '/') {
      problems.push(
        `${REDIRECTS_FILE}: ${from} goes to /, the landing page, but the redirect adds .md for a Markdown copy, and the landing page's copy is /index.md. Send it to the page that replaced ${from}, or to the nearest page that covers it.`,
      );
    } else if (!pages.has(to)) {
      problems.push(
        `${REDIRECTS_FILE}: ${from} goes to ${to}, which is not a page. Send it to the page that replaced ${from}, written as that page's address with no query or #heading.`,
      );
    }
  }

  return problems;
}

// The addresses a Worker route answers, read from the route files (`llms[.]txt.ts` answers `/llms.txt`), and the files in `public/`. A catch-all route is no address.
export function routeAddresses(routesDir: string, publicDir: string): Set<string> {
  const addresses = new Set<string>();
  const walk = (dir: string, prefix: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), `${prefix}${entry.name}/`);
        continue;
      }
      const name = entry.name.replace(/\.tsx?$/, '');
      if (name.startsWith('__') || name.includes('$')) continue;
      addresses.add(`/${prefix}${name.replaceAll('[.]', '\u0001').replaceAll('.', '/').replaceAll('\u0001', '.')}`);
    }
  };
  walk(routesDir, '');
  for (const entry of readdirSync(publicDir, { withFileTypes: true })) {
    if (entry.isFile()) addresses.add(`/${entry.name}`);
  }
  return addresses;
}
