import type * as PageTree from 'fumadocs-core/page-tree';
import {
  Children,
  Fragment,
  createElement,
  isValidElement,
  type ReactNode,
} from 'react';
import { ApiMethod, parseApiMethod } from '@/components/api-method';
import { tagSlug } from './api-map';
import spec from '../../openapi.json';

// The Reference tab folder's title from `meta.json`, lowercased; the API's tag folders are its only folders.
const REFERENCE_TITLE = 'reference';

// Folders match tags by the slug fumadocs-openapi makes from the tag name, not the display name the loader derives ("Api keys" for "API keys").
type Tag = { name: string; 'x-operation-order'?: string[] };

const TAGS = new Map(
  (spec.tags as Tag[]).map((tag, index) => [
    tagSlug(tag.name),
    { name: tag.name, index, order: new Map((tag['x-operation-order'] ?? []).map((id, position) => [id, position])) },
  ]),
);

function folderTag(folder: PageTree.Folder) {
  for (const child of folder.children) {
    if (child.type !== 'page' || !child.url.startsWith('/reference/api/')) continue;
    return TAGS.get(child.url.split('/')[3] ?? '');
  }
  return undefined;
}

function tagRank(node: PageTree.Node): number {
  if (node.type !== 'folder') return -1;
  return folderTag(node)?.index ?? TAGS.size;
}

// An operation the tag's x-operation-order leaves out sorts last.
function orderOperations(folder: PageTree.Folder): PageTree.Node[] {
  const order = folderTag(folder)?.order;
  const rank = (node: PageTree.Node) =>
    (node.type === 'page' ? order?.get(node.url.split('/').pop() ?? '') : undefined) ?? Number.MAX_SAFE_INTEGER;
  return [...folder.children].sort((a, b) => rank(a) - rank(b));
}

export function isTagFolder(node: PageTree.Node): node is PageTree.Folder {
  return (
    node.type === 'folder' &&
    node.children.some((child) => child.type === 'page' && child.url.startsWith('/reference/api/'))
  );
}

function sortTagFoldersInPlace(
  nodes: PageTree.Node[],
  rank: (node: PageTree.Node) => number,
): PageTree.Node[] {
  const folders = nodes.filter(isTagFolder).sort((a, b) => rank(a) - rank(b));
  return nodes.map((node) => (isTagFolder(node) ? folders.shift()! : node));
}

function nodeName(name: PageTree.Node['name']): string {
  return typeof name === 'string' ? name : String(name ?? '');
}

function decorateOperationName(name: PageTree.Item['name']): PageTree.Item['name'] {
  if (!isValidElement<{ children?: ReactNode }>(name)) return name;

  const children = Children.toArray(name.props.children);
  const methodIndex = children.findIndex((child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return false;
    return parseApiMethod(child.props.children) !== undefined;
  });
  if (methodIndex === -1) return name;

  const methodNode = children[methodIndex];
  if (!isValidElement<{ children?: ReactNode }>(methodNode)) return name;
  const method = parseApiMethod(methodNode.props.children);
  if (!method) return name;

  const title = children.filter(
    (child, index) =>
      index !== methodIndex &&
      (typeof child !== 'string' || child.trim().length > 0),
  );

  return createElement(
    Fragment,
    null,
    createElement(ApiMethod, {
      key: 'method',
      method,
    }),
    ...title,
  );
}

function decorateOperation(node: PageTree.Node): PageTree.Node {
  return node.type === 'page'
    ? { ...node, name: decorateOperationName(node.name) }
    : node;
}

export function regroupApiReference(tree: PageTree.Root): PageTree.Root {
  return {
    ...tree,
    children: tree.children.map((node) =>
      node.type === 'folder' &&
      nodeName(node.name).trim().toLowerCase() === REFERENCE_TITLE
        ? {
            ...node,
            children: sortTagFoldersInPlace(node.children, tagRank).map((child) =>
              isTagFolder(child)
                ? {
                    ...child,
                    name: folderTag(child)?.name ?? child.name,
                    defaultOpen: false,
                    children: orderOperations(child).map(decorateOperation),
                  }
                : child,
            ),
          }
        : node,
    ),
  };
}
