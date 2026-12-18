import type { ComponentProps } from 'react';
import Link from 'fumadocs-core/link';
import release from '@/generated/marfa-release.json';

// The version comes from the monorepo's latest tag, because the API description's version is the contract version.
export function ReleaseLabel() {
  return (
    <Link
      href="/changelog"
      className="w-fit text-xs text-fd-muted-foreground transition-colors hover:text-fd-foreground"
    >
      Marfa {release.version}
    </Link>
  );
}

function WebsiteLink() {
  return (
    <a
      href="https://withmarfa.com"
      aria-label="WithMarfa website"
      title="withmarfa.com"
      className="-m-1 rounded-md p-1"
    >
      <img src="/favicon.svg" alt="" className="size-4" />
    </a>
  );
}

// fumadocs-ui 16.19.11 hides the default sidebar footer on desktop; this function form shows the label at every width and keeps the default footer beneath it.
export function SidebarFooter(props: ComponentProps<'div'>) {
  return (
    <>
      <div className="flex items-center justify-between px-6 py-2.5">
        <ReleaseLabel />
        <WebsiteLink />
      </div>
      <div {...props} />
    </>
  );
}
