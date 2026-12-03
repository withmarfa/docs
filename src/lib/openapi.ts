import { createOpenAPI } from 'fumadocs-openapi/server';
import rawSpec from '../../openapi.json';

type TagLike = { name: string; description?: string };
type SpecLike = {
  tags?: TagLike[];
  paths?: Record<string, Record<string, { tags?: string[] }>>;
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
function withUsedTagsDeclared<T>(spec: T): T {
  const doc = spec as SpecLike;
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

  if (missing.length === 0) return spec;
  return {
    ...doc,
    tags: [...(doc.tags ?? []), ...missing.map((name) => ({ name }))],
  } as T;
}

// The spec is bundled, not read from disk, so it renders on the Worker without filesystem access.
const spec = withUsedTagsDeclared(rawSpec);

export const openapi = createOpenAPI({
  input: { 'marfa.json': spec as never },
});

