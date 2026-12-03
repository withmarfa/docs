// Runs the kit's page-limits check over the real pages; the rules are the kit's, the numbers are `page-limits.json`.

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
