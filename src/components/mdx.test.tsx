import { describe, expect, it } from 'vitest';
import { getMDXComponents } from './mdx';

// What an MDX page can use without importing it. The docs-kit's components are
// tested in the docs-kit; this holds the ones the docs add and that a page
// uses by name.
describe('MDX components', () => {
  const components = getMDXComponents();

  it.each(['ApiMap', 'Changelog', 'Icon', 'ReferenceList', 'Figure', 'Sequence'])('registers %s', (name) => {
    expect(components[name]).toBeTypeOf('function');
  });

  it('keeps the docs-kit components a page uses', () => {
    for (const name of ['Callout', 'Cards', 'Steps', 'Terminal', 'Tabs', 'Files', 'CodeBlockTabs']) {
      expect(components[name], name).toBeDefined();
    }
  });

  it('lets a page pass a component of its own over a registered one', () => {
    const Mine = () => null;
    expect(getMDXComponents({ Callout: Mine }).Callout).toBe(Mine);
  });
});
