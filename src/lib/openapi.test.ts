import { createOpenAPI } from 'fumadocs-openapi/server';
import { expect, it } from 'vitest';
import spec from '../../openapi.json';
import { buildApiReference } from './openapi';
import { source } from './source';

it('gives an API page the props the package makes for it', async () => {
  const { files } = await createOpenAPI({ input: { 'marfa.json': spec as never } }).staticSource({
    baseDir: 'reference/api',
    groupBy: 'tag',
  });
  const page = source.getPage(['reference', 'api', 'items', 'createItem']);
  const file = files.find(({ path }) => path === page?.path);
  if (page?.type !== 'openapi' || file?.type !== 'page') throw new Error('createItem has no page');
  expect(await page.data.getOpenAPIPageProps()).toEqual(file.data.getOpenAPIPageProps());
});

it('gives an operation whose tag is not declared a page', async () => {
  const { reference } = await buildApiReference(
    JSON.stringify({
      openapi: '3.1.0',
      info: { title: 'Marfa', version: '1' },
      tags: [{ name: 'Items', 'x-operation-order': ['listItems'] }],
      paths: {
        '/items': { get: { operationId: 'listItems', tags: ['Items'], responses: {} } },
        '/keys': { get: { operationId: 'listKeys', tags: ['API keys'], responses: {} } },
      },
    }),
  );
  expect(reference.pages.map((page) => page.path)).toEqual([
    'reference/api/items/listItems.mdx',
    'reference/api/api-keys/listKeys.mdx',
  ]);
  expect(reference.tags).toEqual([
    { name: 'Items', order: ['listItems'] },
    { name: 'API keys', order: [] },
  ]);
});

it.each([
  ['is not JSON', '{ "openapi": ', /JSON/],
  ['holds no operation', '{ "openapi": "3.1.0", "paths": {} }', /no operation/],
])('refuses a description that %s', async (_name, description, message) => {
  await expect(buildApiReference(description)).rejects.toThrow(message);
});
