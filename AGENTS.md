# Marfa docs

The source of the documentation site at `docs.marfa.so` and the status page at `status.marfa.so`: Fumadocs on TanStack Start, deployed as two Cloudflare Workers. The contract, `openapi.json` and the code in withmarfa/marfa are the source of truth for what the docs say.

## Instruction files

- Before writing a page, read `STYLE.md`, the one place the writing rules live.
- Before adding, moving or wiring a page, read `content/AGENTS.md`.
- Before changing `src/`, read `src/AGENTS.md`.
- Each `CLAUDE.md` is a symlink to the `AGENTS.md` beside it. Edit the `AGENTS.md`.
- **Put no `.md` file under `content/docs/`.** Every `.md` and `.mdx` file there is a page, so an instruction file there fails the build or is published.

## Commands

```bash
pnpm install          # also generates .source/
pnpm dev              # the docs site, http://localhost:3000
pnpm exec vite dev -c vite.status.config.ts   # the status page, port 3001
pnpm build            # the docs site, with a full prerender
pnpm build:status     # the status page
pnpm types:check      # both targets; run both builds first
pnpm test             # all tests, including the content lint and page limits
pnpm exec vitest run src/lib/content-lint.test.ts   # one test file
bash .github/scripts/<name>.test.sh   # the tests for one shell script
```

- **Run `pnpm build` and `pnpm build:status` before `pnpm types:check`.** Both generated route trees register in one global interface, so without both builds a target's route types become `undefined`.
- Vitest looks for tests only under `src/`, so the tests for the TypeScript and `.mjs` files in `scripts/` are in `src/lib/`.

## Working here

- Read Code Review Rules, at the end of this file, before you build: a finished change is held to them.
- American English in code, comments and commits.
- Use pnpm with the committed lockfile, on Node 22.22.2 or later, or 24.15 or later on Node 24. jsdom sets that floor.
- **This repository is public.** Commit no internal hostname, private IP address, personal path, key or token, in a page or anywhere else.
- **Never edit `src/generated/` or `openapi.json` by hand.** Only the sync scripts write them.
- **`src/status/` is a second site with its own build,** `vite.status.config.ts`, which writes `dist-status/` and deploys from `wrangler.status.jsonc`. `public/` serves both sites.
- The changelog sync and the staleness report use only Node built-ins, because CI runs the report without installing anything.

## Who changes a page

- **Something new,** such as a plugin, a feature or a concept with no page, gets its page from whoever builds it, in a pull request here that merges once the thing is released.
- **A change to something already documented** opens an issue on withmarfa/docs, not a pull request. The release agent rewrites pages from those issues ("Docs pass at each release"). Nobody else edits an existing page for a code change.

### The telemetry page

`/run/telemetry` starts with what Marfa shows its owner itself (`marfa attention`, the server's log, a webhook on `attention.raised`) and comes to destinations last. PostHog is one optional route, never part of Marfa: Marfa sends nothing about itself until its owner sets where.

## Syncing

Each script checks its inputs before it writes and says what it refuses. The header of each shell script lists what it writes. After changing one, run its test: `.github/scripts/sync-from-marfa.test.sh` or `.github/scripts/sync-from-plugins.test.sh`.

### From marfa

```bash
MARFA_ROOT=/path/to/marfa scripts/sync-from-marfa.sh   # defaults to ../marfa
```

- Use a marfa checkout on an up-to-date `main` with its tags fetched.
- Run it after an API, glossary, CLI, contract table or release change lands in marfa, and open a sync pull request.
- **Fix a gap in `openapi.json` or a generated table in marfa's generator, never here.** The script takes only what marfa generates and commits. A list marfa doesn't generate gets a source there first.
- **The script also adds the docs addresses that marfa's Rust names to `src/lib/cited-addresses.json`,** which only grows (`src/AGENTS.md`, "Printed addresses"). It reads them at the latest release tag, and everything else from the checkout. When it says that no page has an address, look at the file it names: if a program prints the address, add it to the list, with its page or its redirect.
- The script writes tables and labels, with no sentence of its own. What a value means is written on the page that includes the file.
- **A sync can fail tests on pages it didn't touch.** A command or option marfa renamed or removed fails `command-check.test.ts` on every page that names it. A changed glossary row fails `glossary.test.ts` until the page's definition is read against it again (`src/AGENTS.md`, "Tests").

### From plugins

```bash
MARFA_PLUGINS_ROOT=/path/to/plugins scripts/sync-from-plugins.sh   # defaults to ../plugins
MARFA_PLUGINS_TAG=v0.0.9 scripts/sync-from-plugins.sh              # a tagged release instead of main
scripts/sync-from-plugins.sh --relink                              # indexes and headers only, from the copy held
```

- withmarfa/plugins holds the connectors (`connectors/`) and the common type families (`types/`), such as Tickets. Its checkout must be at `origin/main`, or at the tag, with its whole history.
- **Run it after `scripts/sync-from-marfa.sh`,** because the headers link the types the shipped catalog has. The marfa sync runs `--relink` itself, which only rewrites what the docs already hold: it brings nothing new from plugins.
- A connector or family with no page gets one that holds only its generated header. `content/AGENTS.md`, "The Catalog", says what to write in it.

### The changelog

```bash
node --experimental-strip-types scripts/sync-changelog.ts   # GITHUB_TOKEN is used when set
```

- The Changelog page is built from the GitHub release notes of withmarfa/marfa, never written by hand. Run the script after each release's notes are written, and open a pull request with `src/generated/changelog.json`.
- **Fix a wrong note on the GitHub release, then run the script again.** `src/lib/changelog.ts` reads a fixed shape: a summary, an optional `**Breaking:**` paragraph, a `###` section for each part (Server, CLI, Core, TypeScript SDK, Swift SDK) and a `**Full changelog:**` link.

## Docs pass at each release

After each Marfa release, the release agent works every open docs issue whose change is released, whichever release or repository carried it, to `STYLE.md`.

- It reads and changes the pages those issues touch and their close neighbors, not the whole site. It splits, adds or moves pages when a change calls for it.
- It closes an issue that can never ship, with the reason.
- A second reader who didn't write the changes reads them for clarity and lost meaning before they merge.

1. **Sync,** and merge each sync's pull request.
   - If no docs commit has synced the new release tag, run the sync from marfa and merge it before anything else.
   - Once the release's notes are written, run the changelog sync.
   - Once withmarfa/plugins has followed the release, run the sync from plugins. `src/generated/connectors/source.json` says which commit the docs hold.
2. **Work every ready docs issue.** Close each when its page is right.
3. **Run the staleness report** between the commits that synced the previous release and the new one. It finds pages that cite something the release changed and that no issue named:

   ```bash
   git log --format='%h %ad %s' --date=short -- src/generated/marfa-release.json
   git show <commit>:src/generated/marfa-release.json   # which release a commit synced
   node --experimental-strip-types scripts/staleness-report.ts <previous-release-commit> <new-release-commit>
   ```

4. **Check each page it lists that no issue covered.** Read the passage that cites what changed against the contract and the API description, and change it only if it is out of date. "No change needed" is a normal answer. Do the pages under "chapter changed" last.

A pull request that changes `openapi.json` or `src/generated/contract-index.json` gets the same report in the summary of its `Docs reports` job. The report can't fail the job.

## Getting work to `main`

- Make worktrees in `.claude/worktrees/`: `git worktree add .claude/worktrees/<name> -b <branch> origin/main`.
- Use Conventional Commits with a scope, such as `docs(build):` or `fix(mcp):`.
- Work reaches `main` only through a pull request, one logical change each.
- Open a pull request as a draft, with the headings **Summary**, **Changes**, **Testing**, **Notes for reviewers** and **Checklist**. Fill in the first three and tick every box honestly, or the required check `Pull request description` fails.
- The required checks are `Full CI` and `Pull request description`. On a draft, `Full CI` is named `Draft CI`, so the pull request can't merge until it is marked ready and CI runs again.
- A session merges its own pull request once the review its risk calls for is done, with that depth stated on the pull request: squash, branch deleted.
- **A change that passes every check locally doesn't wait for `Full CI`,** unless it changes a workflow or how the site is published:
  1. Run `pnpm test`, `pnpm build`, `pnpm build:status`, `pnpm types:check` and every `.github/scripts/*.test.sh`, and say so under Testing. Run the shell tests with `GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=init.defaultBranch GIT_CONFIG_VALUE_0=master`, as on a runner.
  2. Mark the pull request ready, wait for `Pull request description`, and cancel the CI run that started.
  3. Merge with `gh pr merge <n> --squash --admin --delete-branch`.
- Update a branch only for a conflict or for something on `main` it needs. When `main` is red, fix it first, in one small pull request, because it fails the checks of every open pull request.
- After the merge, run `git worktree remove`, then `git branch -D` (git sees a squash-merged branch as unmerged), then `git pull --ff-only` on `main`. If git refuses a removal, report it; don't force it.
- **A run that Dependabot starts on a pull request is held:** its jobs are skipped, so the required check blocks the merge. To run it, use `gh pr ready --undo <n> && gh pr ready <n>`, or push to the branch. A rerun stays held, and closing the pull request drops the update.

## CI and publishing

- **Never add a `paths` filter to `ci.yml`:** a filtered-out run leaves the required check pending. `.github/scripts/ci-changes.sh` decides what a change can skip.
- A new job that a pull request can start must skip a run that Dependabot starts, with the same condition as the other jobs in `ci.yml`.
- Every workflow runs on GitHub-hosted `ubuntu-latest`. The `CodeQL` workflow owns code scanning, so GitHub's default CodeQL setup stays off.
- **Merging to `main` publishes.** `Publish` runs when `CI` succeeds on `main`. It deploys each site from its own job, only when something that site builds from changed, and fails unless the site's `/version.json` reports the deployed commit.
- **Never build both targets and then run a bare `wrangler deploy`.** The Cloudflare plugin writes one deploy pointer per project root, so it deploys whichever target built last.
- **To run `Publish` by hand,** set `mode` to `check` to compare each live commit with `main` and check that the status store is still written, or to `publish` to deploy. `target` limits it to `docs` or `status`. It has no schedule, and a red run is the only signal.
- When `Publish` can't deploy, use `pnpm run deploy` or `pnpm run deploy:status` from an authenticated shell. `pnpm deploy` is a pnpm built-in that doesn't run the script.
- Deploying uses the `CLOUDFLARE_API_TOKEN` secret and the `CLOUDFLARE_ACCOUNT_ID` variable. The analytics key is the `POSTHOG_PROJECT_KEY_SITES` variable, passed to the build as `DOCS_POSTHOG_KEY`. Never commit any of them.

## Comments

A comment says only what the code cannot, and when in doubt, it goes. It stays for these four reasons only, in as few lines as it needs:

1. **A constraint from outside,** such as Fumadocs, TanStack Start, Cloudflare Workers, GitHub Actions or a browser. Check the claim for the version in `pnpm-lock.yaml` first, and name the version or link the source. Don't write a claim that can't be settled cheaply, unless it guards working code: then one line says what not to replace that code with, and the claim goes to an issue.
2. **A trap the code cannot carry:** an ordering, a race, a guard, a retry, a fallback, or why a CI job, step or filter is shaped as it is, that a competent agent reading only the code would "fix" and break. Try a name, a type, an assertion or a test first. In tests, this includes why a wait is needed and the witness of a test that asserts absence.
3. **Documentation of a public API.** The site has none, so an internal item gets no doc comment, and a trap there is a plain `//` line.
4. **A comment a tool requires,** such as a lint, `@ts-expect-error` or `shellcheck` reason, or a license header, and a sync script's short header, which lists what it writes and refuses.

Never write narration, history ("previously", "no longer", "used to"), our issue or pull request numbers, people, `TODO` or `FIXME`, a paragraph where one line does, or text repeated from this file. Why something was built and what is left to do go in the issue. How a change was made, and the answer to a reviewer, go in the pull request.

`scripts/check-comments.mjs` catches some of this in CI, and review holds the rest.

## Code Review Rules

Report only a problem you can show: name the page, input or step, and what goes wrong. Leave formatting, and what the content lint and CI catch, to them. `content/AGENTS.md` and `src/AGENTS.md` add rules for their areas.

- **Untrue against marfa.** Flag a Marfa name, field, error code, rule or example that marfa's contract, `openapi.json` or code contradicts. Safe path: check it there and link the rule's heading.
- **Generated file edited.** Flag a hand edit under `src/generated/` or to `openapi.json`. Safe path: fix the source in marfa and run the sync.
- **Publishing weakened.** Flag a `paths` filter on `ci.yml`, a deploy that can run where both targets were built, a self-hosted runner, or a publish job that no longer checks `/version.json`.
- **Worker route frozen.** Flag a change to the prerender filter in `vite.config.ts` that freezes `/version.json`, `/mcp` or anything under `/api/` as a static file.
- **Private detail committed.** Flag a token, key, account ID, internal hostname or personal path in a tracked file.
- **Comments.** Flag a comment that [Comments](#comments) bans, and an explanation added to answer a review: the answer belongs in the pull request. Flag a cut comment that guarded a trap or an outside constraint.
- **Stale instructions.** Flag a change that leaves an `AGENTS.md`, `STYLE.md`, the README or a comment untrue, and fix it in the same pull request.
