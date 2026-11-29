import { getDocsKitMDXComponents } from '@withmarfa/docs-kit/mdx';
import type { MDXComponents } from 'mdx/types';
import { ApiMap } from './api-map';
import { Changelog } from './changelog';
import { Icon } from './icon';
import { ReferenceList } from './reference-list';
import { visualComponents } from './visuals';

/** What an MDX page can use without importing it: the docs-kit's components, and this site's own. */
export function getMDXComponents(components?: MDXComponents) {
  return getDocsKitMDXComponents({
    ApiMap,
    Changelog,
    Icon,
    ReferenceList,
    ...visualComponents,
    ...components,
  });
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
