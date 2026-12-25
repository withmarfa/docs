import { withoutTrailingSlash } from '@withmarfa/docs-kit';
import type { Stage } from '@withmarfa/docs-kit/server';
import printed from './address-redirects.json';

export type AddressRedirects = Readonly<Record<string, string>>;

export const ADDRESS_REDIRECTS: AddressRedirects = printed;

// The stage drops the trailing slash itself, so a slash address takes one hop and not two through the kit's slash redirect.
export function addressRedirects(redirects: AddressRedirects): Stage {
  const moved = new Map(Object.entries(redirects));
  return async (request, next) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return next(request);
    const url = new URL(request.url);
    const path = withoutTrailingSlash(url.pathname);
    const markdown = path.endsWith('.md');
    const page = moved.get(markdown ? path.slice(0, -'.md'.length) : path);
    if (page === undefined) return next(request);
    url.pathname = markdown ? `${page}.md` : page;
    return new Response(null, { status: 301, headers: { Location: url.toString(), Vary: 'Accept' } });
  };
}
