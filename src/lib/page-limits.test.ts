/**
 * Holds every page to its kind (STYLE.md, "Page types"): a word ceiling, caps
 * on code blocks, sample output and headings, and a `job` line. The rules and
 * how a page is measured are in `@withmarfa/docs-kit/page-limits`, which tests
 * them over bad samples; the numbers are in `page-limits.json`. This runs the
 * check over the real pages.
 */

import { fileURLToPath } from 'node:url';
import * as vitest from 'vitest';
import { definePageLimitsSuite } from '@withmarfa/docs-kit/page-limits';
import type { Limits } from '@withmarfa/docs-kit/page-limits';
import config from './page-limits.json';

definePageLimitsSuite({
  vitest,
  contentDir: fileURLToPath(new URL('../../content/docs', import.meta.url)),
  limits: config as Limits,
});
