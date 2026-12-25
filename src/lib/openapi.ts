import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createOpenAPI, type OpenAPIPageData, type OpenAPIPageProps_Spec } from 'fumadocs-openapi/server';
import type { Plugin } from 'vite';
import { buildApiMap } from './api-map.ts';

// Imports nothing from `@/`, because `vite.config.ts` loads it outside Vite.

type SpecLike = {
  tags?: { name: string; description?: string; 'x-operation-order'?: string[] }[];
  paths?: Record<string, Record<string, { tags?: string[] }>>;
};

export type ApiPageData = Omit<OpenAPIPageData, 'getOpenAPIPageProps' | 'getSchema'>;
export type ApiPageProps = OpenAPIPageProps_Spec;
export type ApiReference = {
  pages: { type: 'page'; path: string; data: ApiPageData; props: Omit<ApiPageProps, 'payload'> }[];
  tags: { name: string; order: string[] }[];
};

const HTTP_METHODS = new Set([
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'head',
  'options',
  'trace',
]);

// `groupBy: 'tag'` builds a folder per declared tag, so an operation with an undeclared tag would silently get no page. This supplies the name only.
function withUsedTagsDeclared(doc: SpecLike): SpecLike {
  const declared = new Set((doc.tags ?? []).map((tag) => tag.name));
  const missing: string[] = [];

  for (const operations of Object.values(doc.paths ?? {})) {
    for (const [method, operation] of Object.entries(operations)) {
      if (!HTTP_METHODS.has(method)) continue;
      for (const tag of operation.tags ?? []) {
        if (declared.has(tag)) continue;
        declared.add(tag);
        missing.push(tag);
      }
    }
  }

  if (missing.length === 0) return doc;
  return { ...doc, tags: [...(doc.tags ?? []), ...missing.map((name) => ({ name }))] };
}

export async function buildApiReference(description: string): Promise<{ reference: ApiReference; payload: ApiPageProps['payload'] }> {
  const spec = withUsedTagsDeclared(JSON.parse(description));
  const { files } = await createOpenAPI({ input: { 'marfa.json': spec as never } }).staticSource({
    baseDir: 'reference/api',
    groupBy: 'tag',
  });

  let shared: ApiPageProps['payload'] | undefined;
  const pages = files.flatMap((file) => {
    if (file.type !== 'page') return [];
    const { getOpenAPIPageProps, getSchema: _, ...data } = file.data;
    const { payload, ...props } = getOpenAPIPageProps();
    shared = payload;
    return [{ ...file, data, props }];
  });
  if (!shared) throw new Error('openapi.json describes no operation, so the API reference would have no page.');

  const tags = (spec.tags ?? []).map((tag) => ({ name: tag.name, order: tag['x-operation-order'] ?? [] }));
  return { reference: { pages, tags }, payload: shared };
}

const REFERENCE = 'virtual:api-reference';
const PAYLOAD = 'virtual:api-reference/payload';
const MAP = 'virtual:api-reference/map';

const asModule = (value: unknown) => `export default /*#__PURE__*/ JSON.parse(${JSON.stringify(JSON.stringify(value))});`;

// Builds the API reference in Node, because Cloudflare limits the CPU time a Worker's startup may use.
export function apiReference(): Plugin {
  let file: string;
  let areas: string;
  let built: { description: string; result: ReturnType<typeof buildApiReference> } | undefined;

  return {
    name: 'marfa-docs:api-reference',
    configResolved(config) {
      file = resolve(config.root, 'openapi.json');
      areas = resolve(config.root, 'src/lib/api-map-areas.json');
    },
    resolveId(id) {
      if ([REFERENCE, PAYLOAD, MAP].includes(id)) return `\0${id}`;
    },
    async load(id) {
      if (![REFERENCE, PAYLOAD, MAP].includes(id.slice(1))) return;
      this.addWatchFile(file);
      const description = readFileSync(file, 'utf8');
      if (id === `\0${MAP}`) {
        this.addWatchFile(areas);
        return asModule(buildApiMap(JSON.parse(description), JSON.parse(readFileSync(areas, 'utf8'))));
      }
      if (built?.description !== description) built = { description, result: buildApiReference(description) };
      const { reference, payload } = await built.result;
      return asModule(id === `\0${PAYLOAD}` ? payload : reference);
    },
  };
}
