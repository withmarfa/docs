# Pages

How pages are placed and wired into the site. `STYLE.md` at the repository root says how they are written and which tab holds what. This file sits above `content/docs/` because every `.md` and `.mdx` file inside that folder is published.

## Placing a page

- **A page goes in the folder of its tab,** and its address starts with that tab's segment: `use/`, `run/`, `build/`, `catalog/` or `reference/`. Home's folder is `(home)/` and its segment is the root. A folder in parentheses adds nothing to an address.
- **A new page needs its file and an entry in its folder's `meta.json`,** under the group a reader would name. The connectors folder is the exception: it lists no pages, and the sidebar orders them by file name.
- **A page's kind** comes from its folder, unless its frontmatter or `src/lib/page-limits.json` sets `kind`. Build's concept pages come first, under Concepts, and each needs `kind: concept` in one of the two. A page named `fix-*` is a fix page.
- **No tab or group has a landing page or an index of cards.** A tab opens on the first page its sidebar lists.
- **The header tabs come from `SECTIONS` in `src/components/site.tsx`,** not from `meta.json`. A new or renamed tab, or a new first page in a tab, needs both.
- Renaming the Reference tab also needs `REFERENCE_TITLE` changed in `src/lib/api-reference-tree.ts`, which finds the tab by its title.
- **A slug in `(home)/` must not be** a name the Worker answers at the root (`api`, `assets`, `mcp`, `llms`, `llms-full`, `docs-map`, `version`), a tab's segment, or `docs`, which `marfa docs` strips as a prefix.
- **Always link to a page's full address.** `marfa docs` and the docs tools also find a page by its last segment alone, such as `cli` for `/reference/cli`, but the site doesn't: that address is a 404.
- **A renamed or removed page gets no redirect, unless a released program prints its address.** Change every link to it: in pages, `src/`, tests and the other WithMarfa repositories. The tests find a broken link in a page or the site code, but not in the text the agent surfaces return, such as the example path in the `docs_fetch` description in `src/lib/mcp/tools.ts`. A released program can't be fixed, so `cited-addresses.test.ts` fails when a page one prints goes, and `src/AGENTS.md`, "Printed addresses", says where its redirect goes.

## The API reference

- Every operation page is generated from `openapi.json`. `reference/api/` holds only the hand-written overview, and Errors is `reference/errors.mdx`.
- An operation's address is `/reference/api/<group>/<operationId>`, where the group is its tag in lowercase with hyphens for spaces, such as `/reference/api/api-keys/createKey`.
- When a sync brings a new tag, add it to the area a reader would look in, in `src/lib/api-map-areas.json`.

## The Catalog

- **A type page,** core or system, takes its title and description from the type and includes the type's generated file. A core type's page ends with one `## Example` item that a test checks. Marfa writes system items itself, so their pages have none.
- **When marfa ships a type or an edge type,** add its page and its `meta.json` entry in the folder of its family. Leave explanation to Build.
- Include `catalog/edge-types.md`, `permissions.md` and `event-types.md` on Catalog pages only. Every other page links to the Catalog.
- **A connector page or a type family's page** starts as the header that `scripts/sync-from-plugins.sh` writes. Write a connector's sections after the include, opening with `## Add the plugin`, because `marfa plugins install` sends people there to find what the plugin asks for. Replace the generated `description` and `job` with your own. The sync never overwrites a page or edits a `meta.json`, so add a new family to `catalog/(types)/meta.json` yourself.
- A connector's header shows the most it can carry back. No plugin manifest says which setting turns that off, so the page says it.
- **Icons appear only on types and connectors.** `remarkIcons` draws a type's icon and a connector's mark at build time from their IDs. Never add an icon to a callout, a card or a heading.

## Wiring a page

- Frontmatter holds `title`, `description` and `job`, and `kind`, `headTitle` and `sidebar_label` where they are needed (`STYLE.md`, "Naming"). A Catalog type page also holds `identifier`, the type's ID.
- A page uses what `src/components/mdx.tsx` registers without importing it. Import anything else from `fumadocs-ui/components/`.
- **Show a generated file with `<include cwd>src/generated/<file>.md</include>`.** Add `#<heading-id>` for one section, which ends at the next heading of any level. Never copy generated text into a page or show it through a component: the include keeps the Markdown copy and the docs tools in step with the HTML.

## Code Review Rules

- **Page not wired.** Flag a page missing from its `meta.json`, a root slug that collides, or a tab change without a matching `SECTIONS` entry.
- **Generated text copied.** Flag a generated table, CLI section or install step written into a page instead of included.
- **Lost in the Markdown copy.** Flag a component a page relies on that `source.config.ts` leaves out of the copy (`STYLE.md`, "Components").
