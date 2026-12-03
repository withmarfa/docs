import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

// Icons come from two pinned Iconify sets at build time; marfa's contract (`types/icon-name`) accepts an ID only from these at these versions.
export const ICON_SETS = {
  lucide: { package: '@iconify-json/lucide', version: '1.2.153' },
  'simple-icons': { package: '@iconify-json/simple-icons', version: '1.2.102' },
} as const;

export type IconSetName = keyof typeof ICON_SETS;

export interface IconData {
  body: string;
  width: number;
  height: number;
}

interface IconifySet {
  prefix: string;
  width?: number;
  height?: number;
  icons: Record<string, { body: string; width?: number; height?: number; hidden?: boolean }>;
}

const sets = new Map<IconSetName, IconifySet>();

function loadSet(name: IconSetName): IconifySet {
  let set = sets.get(name);
  if (!set) {
    const resolve = createRequire(path.join(process.cwd(), 'package.json')).resolve;
    set = JSON.parse(readFileSync(resolve(`${ICON_SETS[name].package}/icons.json`), 'utf8')) as IconifySet;
    sets.set(name, set);
  }
  return set;
}

// An unknown set, name, alias or hidden icon throws, as the contract refuses them: a page never quietly shows no icon where one was meant.
export function resolveIcon(id: string): IconData {
  const [setName, name, ...rest] = id.split(':');
  if (!name || rest.length > 0 || !Object.hasOwn(ICON_SETS, setName)) {
    throw new Error(`"${id}" is not an icon ID from ${Object.keys(ICON_SETS).join(' or ')}.`);
  }
  const set = loadSet(setName as IconSetName);
  const icon = Object.hasOwn(set.icons, name) ? set.icons[name] : undefined;
  if (!icon || icon.hidden) {
    throw new Error(`"${id}" is not an icon in ${ICON_SETS[setName as IconSetName].package} ${ICON_SETS[setName as IconSetName].version}.`);
  }
  return { body: icon.body, width: icon.width ?? set.width ?? 16, height: icon.height ?? set.height ?? 16 };
}
