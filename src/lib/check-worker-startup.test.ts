import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../../scripts/check-worker-startup.mjs', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'check-worker-startup-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(files: Record<string, string>) {
  for (const [name, code] of Object.entries(files)) writeFileSync(join(dir, name), code);
  const { status, stdout, stderr } = spawnSync('node', [script, join(dir, 'index.js')], { encoding: 'utf8' });
  return { status, stdout, stderr };
}

const big = `export default ${JSON.stringify('x'.repeat(6_000_000))};`;

it.each([
  ['an import', "import './pages.js';", "import big from './big.js'; console.log(big);"],
  ['a re-export', "export { pages } from './pages.js';", "export * from './big.js'; export const pages = [];"],
])('fails on a large module reached through %s, and names it', (_name, index, pages) => {
  const { status, stdout } = run({ 'index.js': index, 'pages.js': pages, 'big.js': big });
  expect(status).toBe(1);
  expect(stdout).toMatch(/^::error::.* loads 3 modules at startup, 6\.00 MB .*The largest are big\.js \(6\.00 MB\)/);
});

it('passes when the large module loads on demand', () => {
  const { status, stdout } = run({
    'index.js': "import 'node:fs'; import './pages.js';",
    'pages.js': "export const load = () => import('./big.js');",
    'big.js': big,
  });
  expect(status).toBe(0);
  expect(stdout).toContain('loads 2 modules at startup');
});

it.each([
  ['a module is missing', "import './absent.js';", /absent\.js/],
  ['a module does not parse', 'import {', /index\.js: /],
])('fails when %s', (_name, index, message) => {
  const { status, stderr } = run({ 'index.js': index });
  expect(status).toBe(1);
  expect(stderr).toMatch(message);
});
