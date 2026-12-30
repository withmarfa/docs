# Site code

The code of the docs site and the status page. The root `AGENTS.md` still applies, including its Comments section.

**The shared look and plumbing is `@withmarfa/docs-kit`** (withmarfa/docs-kit): the header, page and error components, the MDX components, the styles, search, the Markdown copies, `llms.txt`, the sitemap, the Worker stages, the build constants and the page-limits check. InkKit's docs build on it too, so change what a kit export does in the kit, with a version bump. Don't patch it here.

## Agent surfaces

- **`src/lib/docs-tools.ts` is the one implementation of docs search, page fetch and the topic list.** The MCP server, the JSON addresses and the site's search box all call it. Change behavior there, never in one caller.
- **Search ranking:** the mechanics are the kit's `createSearch`, and how this site weighs its pages is in `docs-tools.ts`. A row in `docs-search.test.ts` pins each question a reader brings, so add one with a ranking change.
- **MCP server:** add a case to `src/lib/mcp/server.test.ts` before you change anything a client can see. A change to a tool's name, input or result updates the server's instructions, the tool descriptions and `content/docs/reference/docs-mcp-server.mdx` together.
- **`marfa docs` in withmarfa/marfa reads `/api/docs/search`, `/api/docs/topics` and the `.md` copies.** A change to their shapes or status codes needs a matching change there. It also relies on `findPage`, which finds a page by its last segment alone, so `marfa docs cli` reaches `/reference/cli`.
- **`source.config.ts` decides what each component becomes in the Markdown copy,** which `.md`, `llms-full.txt`, a page address that asks for Markdown and the docs tools serve. `Changelog` and `ApiMap` draw data that isn't in the page's MDX, so each has a second writer there. Change the component and its writer together.
- `llms-full.txt` leaves out the generated operation pages and the changelog (`inLlmsFull` in `src/lib/source.ts`), and the opening of `llms.txt` (`src/lib/docs-map.ts`) says so. Change the two together.
- **Neither Iconify package may reach the Worker or the browser bundle.** `src/lib/icons.ts` reads them in Node at build time, so a page carries only the icons it shows. Their versions are the ones marfa's contract names, and move with it.
- **Response codes on API pages** are drawn by `src/components/response-codes.tsx` through options `fumadocs-openapi` documents, with no patch to the package: `renderResponseTabs` for the example responses, and `showResponseSchema: false` with `ResponseBody` placed in `renderOperationLayout` and `renderWebhookLayout` for the response body. When you upgrade the package, read its `content` options again for a new slot.

## Worker entry

- **A new request-level behavior is a stage** in `src/lib/worker.ts`, with a case in `src/lib/worker.test.ts`. One that every docs site needs is a stage in the kit. A stage with its own logic sits in its own module and takes what it needs from `createWorkerHandler`'s options, so a test can run it with fakes.
- **The order matters:** counting, rate limit, printed-address redirect, search warm-up, trailing slash, Markdown negotiation, static files. Counting is outermost so that it sees the final response.
- **`runWorkerFirst` in `cloudflare.config.ts` must cover page addresses.** Prerendered pages are static files, and a static file otherwise answers before the Worker reads the `Accept` header.
- **One address per page, without a trailing slash.** `htmlHandling: 'drop-trailing-slash'` and the kit's `trailingSlash` stage keep it so. Never write an internal link with a trailing slash.
- **Every answer for a page address carries `Vary: Accept`,** and one that prefers Markdown gets the page's Markdown copy.
- `/robots.txt` is a route, not a file in `public/`, because the status page shares that folder. It allows every crawler, AI crawlers included.
- The prerender filter in `vite.config.ts` drops `/version.json`, `/mcp` and `/api/`, because a prerendered Worker route answers from a frozen file.
- **Keep the docs Worker's startup small,** because Cloudflare refuses a Worker that takes more than one second of CPU time to start. `src/lib/openapi.ts` makes the API reference's pages from `openapi.json` at build time, and `src/lib/docs-collection.ts` leaves `async` at its default, which loads each written page on demand. `scripts/check-worker-startup.mjs` fails CI when the modules the Worker imports statically exceed its byte budget. Load what grew on demand, or move its work to build time, before you raise the budget.
- **`pnpm dev` can't show the static files or `runWorkerFirst`,** because it prerenders nothing. Check a change to either with `pnpm build` and `pnpm exec vite preview`, which runs the built Worker as it deploys.

## Printed addresses

- **`src/lib/cited-addresses.json` lists the docs addresses that released Marfa programs print.** A released program keeps printing what it printed, so the list only grows. `scripts/sync-from-marfa.sh` adds what the Rust under `core/` names at the latest release tag, such as in the command line's help and errors, when a page has that address. It can't tell a printed address from one in a comment, which does no harm, and it says which addresses no page has. An address that another WithMarfa program prints, such as the website, is listed by hand, only when shipped code or configuration prints it, not a comment. The list is for what a running program prints, so the addresses in a plugin's skills and README files are not in it: when a page moves, change those links there.
- **`src/lib/address-redirects.json` sends a listed address whose page is gone to the page that replaced it.** `addressRedirects` in `src/lib/address-redirects.ts` is the Worker stage that answers it with a `301`, in one hop, and keeps the query. A `.md` copy of the old address goes to the `.md` copy of the new one. Only a listed address gets an entry: the other pages get no redirect (`content/AGENTS.md`).
- **`cited-addresses.test.ts` fails, and says what to do,** when a listed address has no page, route or redirect, a redirect's target isn't a page or is the landing page, a redirect's old address is a page again, or a listed `#heading` is missing from the page. Change a heading's id with `[#id]`, so a printed link to it survives.

## Analytics

- **The two sites send page views and unhandled errors from the browser, and the docs Worker sends one count for each request to an agent address. Nothing else is sent.** Autocapture, session replay, surveys, heatmaps, feature flags and all storage stay off (`posthogOptions` in the kit), so neither site needs a consent banner.
- **Agent reads are counts only** (`src/lib/agent-reads.ts`). An event never holds an IP address, a cookie, a query, a page's text, the raw `User-Agent` or any other header. A value that came from a client is sent only when it matches a closed list or is the path of a real page. A new property is a decision about what the site learns about its readers: add it to the allowed list in `agent-reads.test.ts` on purpose.
- **Counting never delays or fails a response.** Its limiter is a ceiling on cost, so counting fails closed: when the limiter fails, or the request has no address, the request is served and no event is sent. A `429` is never counted, and neither is the site's search box.
- The status Worker never imports `agent-reads.ts`.
- **Only the kit's `Analytics` imports `posthog-js` as a value,** by dynamic import after hydration. A type-only import is fine. After changing analytics, build both targets and check that no SDK code is in either client entry chunk and that a separate chunk carries it.
- A build without `DOCS_POSTHOG_KEY` is a working state: it loads nothing and reports nowhere.

## Rate limit

- `/mcp`, `/api/docs/search` and `/api/search` need no credential, so `src/lib/rate-limit.ts` limits each client by its address (`CF-Connecting-IP`) with Cloudflare's rate limiting binding. `cloudflare.config.ts` sets the numbers.
- **Keep the numbers well above what an honest agent or a person typing does.** People can share an address, and a service that calls for many people shares one limit. The counts are per Cloudflare location and approximate.
- **The limit fails open:** a limiter that isn't bound or throws, or a request with no address, lets the request through.
- **Nothing here stores the address or sends it to PostHog.** Cloudflare keeps the key in memory.
- **A refused client gets `429` with `Retry-After: 60`.** `/api/docs/search` and `/api/search` answer `{ "error": "rate_limited", "message": ... }`. `/mcp` answers a JSON-RPC error with no id, with the CORS headers a browser client needs. `marfa docs` reports a `429` as `docs_unreachable`.
- Each limiter has its own `namespace`, unique in the Cloudflare account. Two bindings with one namespace share a count.

## Status page

- `src/status/` reads the store that a separate checker writes, and never writes to it. It isn't prerendered, because it answers from the store at request time.
- **The status build has no `@/` alias.** Code under `src/status/`, and any shared module of this repository that it imports, uses relative imports.
- **The page never shows what it did not check as fine.** Checks have stopped when `lastUpdate` is older than `STALE_AFTER_SECONDS` or more than `WRITE_INTERVAL_SECONDS` ahead of the clock (`src/status/lib/state.ts`), which equal the figures in `.github/scripts/check-store-freshness.sh`, and a test keeps them equal. A `lastUpdate` that is not a positive number reads as no checks recorded. Then the header, the rows, the feed and `/api/data` (`stale: true`) say so, and no dot, status or chart line is green or red. The daily bar keeps the colors of the days that were watched.
- **Time nobody was checking counts for nothing.** The checker writes `meta.gaps`. A day wholly inside a gap is unknown, uptime and observed days leave a gap out, and an incident's duration is the time watched. A day an outage began on is never green, even when none of it was watched. The time from `lastUpdate` to now is treated as a gap.
- **A monitor in `PUBLIC_MONITORS` with no check yet is unchecked,** not operational. `/api/data` leaves it out, so the docs header's dot (`src/components/status-indicator.tsx`) shows only when `stale` is `false` and every public monitor is present.

## Focus

- **The focus ring shows only after Tab, never after a click.** A browser matches `:focus-visible` on a clicked element as soon as any key is pressed, so `:focus-visible` alone draws a stray box. The kit's `PointerFocus`, mounted in both root routes, records whether the pointer or Tab came last, and one rule in the kit's `styles.css` ("Pointer and focus") draws the ring.
- **Never add a `:focus` or `:focus-visible` style, `outline: none` or a `focus-visible:` utility to a component.** They bring back a ring after a click. A new control inherits the kit's rule.
- **If a control's box clips the ring** (`overflow: hidden`, a scroll container), add its selector to the inset list at the end of `src/styles/app.css`, which only moves the ring inside with `outline-offset: -2px`.
- A script-focused target that isn't in the tab order needs `tabindex="-1"`, which the rule leaves without a ring.
- Don't hide a control with `opacity: 0` unless it shows again on focus, because its ring is hidden with it.

## Tests

- Tests sit beside the code. Each content lint rule has a test that proves it fires on a bad sample. Give a new rule one.
- **Page limits:** the kit measures a page and `src/lib/page-limits.json` sets the numbers. Change how a word is counted only in the kit, with a case in its test.
- **Command check:** its exceptions are in `src/lib/command-check-allowlist.json`, each with a reason. Add one only for what isn't a `marfa` command or option. Fix a page that names a command that doesn't exist.
- **Glossary:** `src/lib/glossary-sources.json` names the `GLOSSARY.md` row that settles each word on the Glossary page, or the reason it has none, and a fingerprint of the two definitions. When `glossary.test.ts` fails, read both definitions and make the page agree. Then run the test again and paste the fingerprint it gives, because a change to the page changes the fingerprint.

## Code Review Rules

- **Second implementation.** Flag docs search, fetch or topic logic outside `src/lib/docs-tools.ts`.
- **`marfa docs` broken.** Flag a change to the JSON addresses' shapes or status codes, or to the `.md` copies, without the matching change in withmarfa/marfa.
- **Protocol change untested.** Flag a change to what an MCP client sees without a case in `src/lib/mcp/server.test.ts`.
- **Worker bypassed.** Flag a change to `runWorkerFirst` that lets a page address answer from its file without the Worker, `Accept` read anywhere but the Worker stages, or a response for a page address without `Vary: Accept`.
- **Analytics grown.** Flag a value import of `posthog-js` outside the kit's `Analytics`, an option that turns on capture, replay, flags or storage, or an agent-read event that gains an IP address, a cookie, a header, a query, a page's text or a value that came from a client and matched no closed list, or that is sent without `$process_person_profile: false`, awaited by the response, or from a build or test without a key.
- **Limit weakened.** Flag a change that makes the `429` on `/mcp`, `/api/docs/search` or `/api/search` differ from the shapes above, keys a limit on anything but the client's address, stores or sends that address, moves the stage behind work the limit should save, leaves a counted address with no bound on its events, or sends an event for a `429`.
- **Alias in the status build.** Flag an `@/` import that code under `src/status/` can reach.
- **Unchecked shown as fine.** Flag a status page, feed or `/api/data` change that paints a stale page, a gap or a monitor with no check as operational, up or green, or counts unwatched time in uptime.
- **Focus ring bypassed.** Flag a `:focus` or `:focus-visible` rule, other than the inset list in `src/styles/app.css`, `outline: none`, or a `focus-visible:` ring or outline utility on a component, or a ring that shows after a pointer click.
