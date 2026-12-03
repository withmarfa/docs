#!/usr/bin/env bash
# Sourced by the Publish workflow; `read-live-commit.test.sh` drives it against a
# real HTTP server and git history.
#
# `read_live_commit` never returns an empty string and never exits non-zero:
# under `bash -e`, `LIVE="$(curl ... | jq ...)"` takes jq's status, so a parse
# error on an HTML error page would kill the step during the propagation window a
# retry loop exists to wait out. Every failure is a word instead:
#
#   <sha>        the commit the site reports, shape-checked
#   <sha>-dirty  built from a modified working tree, so it matches no commit
#   missing      404, so the route is not deployed
#   unreachable  no usable response: a transport failure, or any status that is
#                neither 2xx nor 404
#   unreadable   a 2xx whose body is not a version document naming a commit

live_version_url() {
  local base
  base="${DOCS_SITE_URL:-https://docs.marfa.so}"
  # The route sets `no-store`, but a cache-buster keeps this from depending on an edge honoring it.
  printf '%s/version.json?cb=%s-%s' "${base%/}" "${GITHUB_RUN_ID:-$$}" "${RANDOM:-0}"
}

read_live_commit() {
  local url body code tmp commit
  url="$(live_version_url)"

  tmp="$(mktemp)"
  # No `--fail`: it discards the body and collapses every HTTP error into one exit
  # code, which filed a missing route under "site is down". The status comes from
  # `-w` on stdout; redirecting stderr into the capture would return the error text
  # as the code. No `--location`: a redirect is a real answer about the deployment.
  code="$(curl --silent --show-error --max-time 20 --write-out '%{http_code}' \
            --output "$tmp" "$url")" || code=''
  if ! printf '%s' "$code" | grep -Eq '^[0-9]{3}$'; then
    rm -f "$tmp"; printf 'unreachable'; return 0
  fi

  body="$(cat "$tmp")"; rm -f "$tmp"

  case "$code" in
    404) printf 'missing'; return 0 ;;
    2*)  ;;
    # curl's own message carries the status to the job log.
    *)   printf 'unreachable'; return 0 ;;
  esac

  commit="$(printf '%s' "$body" | jq -r 'if (.commit | type) == "string" then .commit else empty end' 2>/dev/null)" || commit=''
  # An unchecked value reaches `echo "::error ...::${LIVE}"`, where a second line is
  # parsed as a workflow command. The line count is checked separately because
  # `grep -E '^...$'` anchors per line: a first line that looks like a sha would pass.
  if [ "$(printf '%s' "$commit" | wc -l | tr -d ' ')" != "0" ] \
     || ! printf '%s' "$commit" | grep -Eq '^[0-9a-f]{7,40}(-dirty)?$'; then
    printf 'unreadable'; return 0
  fi
  printf '%s' "$commit"
}

# resolve_main_ref: main's tip, or the literal ref name when it does not resolve. Never fails.
# Inline `git rev-parse origin/main` dies under `bash -e` on a checkout without that
# ref, before `describe_live_state` can return `unknown-ref`.
resolve_main_ref() {
  local main_ref="${MAIN_REF:-origin/main}"
  git rev-parse --verify --quiet "${main_ref}^{commit}" 2>/dev/null \
    || printf '%s' "$main_ref"
}

# describe_live_state <expected-sha> <live-value>: one word, so the decision is testable.
#
#   current        serving exactly what was expected
#   ahead          a later commit still on the comparison branch (a merge landed mid-run)
#   behind         serving an earlier commit on that branch
#   off-main       a real commit that is not on that branch
#   unknown-commit a commit this repository has never heard of
#   unknown-ref    the comparison branch does not resolve: the checkout is at fault
#   dirty          built from a modified tree
#   missing / unreachable / unreadable  passed straight through
#
# Requires a full checkout: on a shallow one, nothing but the tip resolves.
describe_live_state() {
  local expected="$1" live="$2" main_ref="${MAIN_REF:-origin/main}"

  case "$live" in
    missing|unreachable|unreadable) printf '%s' "$live"; return 0 ;;
    *-dirty) printf 'dirty'; return 0 ;;
    # What the build stamps when it runs with no git.
    unknown) printf 'unknown-build'; return 0 ;;
  esac

  [ "$live" = "$expected" ] && { printf 'current'; return 0; }

  git cat-file -e "${live}^{commit}" 2>/dev/null || { printf 'unknown-commit'; return 0; }

  # Order matters: `resolve_main_ref` returns the literal ref name when it does not
  # resolve, so checking `expected` first would answer `unknown-commit` for a broken
  # checkout. `--is-ancestor` exits 1 for false and 128 for an unresolved ref, and
  # `if !` cannot tell them apart.
  git cat-file -e "${main_ref}^{commit}" 2>/dev/null || { printf 'unknown-ref'; return 0; }
  git cat-file -e "${expected}^{commit}" 2>/dev/null || { printf 'unknown-commit'; return 0; }

  # A descendant of `expected` is not necessarily on main: an unmerged branch built
  # on its tip would otherwise read as a benign "ahead".
  if ! git merge-base --is-ancestor "$live" "$main_ref" 2>/dev/null; then
    printf 'off-main'; return 0
  fi

  if git merge-base --is-ancestor "$expected" "$live" 2>/dev/null; then
    printf 'ahead'; return 0
  fi
  printf 'behind'
}

# target_needs_publish <target> <live-value> <deploy-commit>
#
#   0  publish
#   1  nothing this target builds from changed since it last published
#
# Every uncertain case publishes: a wasted deploy costs a minute, a skipped one
# leaves a stale site behind a green run.
#
# The ancestry check wedges the target permanently if left out: a hand-deploy from
# a branch leaves the site serving a commit whose tree equals main's after the
# squash merge, so the diff is empty, the job skips forever, and the freshness
# check reports published-from-somewhere-else with nothing able to correct it.
target_needs_publish() {
  local target="$1" live="$2" deploy="$3"

  case "$live" in
    *[!0-9a-f]*|"") return 0 ;;
  esac

  git cat-file -e "${live}^{commit}" 2>/dev/null || return 0

  # A branch build, a rollback or a rewritten main: a diff against it answers nothing.
  git merge-base --is-ancestor "$live" "$deploy" 2>/dev/null || return 0

  git diff --name-only "$live" "$deploy" 2>/dev/null | paths_touch_target "$target"
}

# behind_but_unaffected <expected> <live> <target>
#
# Each Worker publishes only when something it builds from changed, so one can be
# legitimately behind main. Returns 0 when nothing the target builds from changed
# between the two, so that is not reported as a finding.
behind_but_unaffected() {
  local expected="$1" live="$2" target="$3"
  [ -n "$target" ] || return 1
  git cat-file -e "${live}^{commit}" 2>/dev/null || return 1
  git cat-file -e "${expected}^{commit}" 2>/dev/null || return 1
  git diff --name-only "$live" "$expected" 2>/dev/null | paths_touch_target "$target" && return 1
  return 0
}

# effective_verdict <expected> <live> [target]: `describe_live_state`, with `behind` softened to `unaffected`.
effective_verdict() {
  local verdict
  verdict="$(describe_live_state "$1" "$2")"
  if [ "$verdict" = behind ] && behind_but_unaffected "$1" "$2" "${3:-}"; then
    printf 'unaffected'
    return 0
  fi
  printf '%s' "$verdict"
}

# report_live_state <expected> <live> [target]
#
# Verdict to wording to exit code, here because a `run:` block cannot be tested: a
# green run once passed eight mutations of the YAML, including an inverted tip check.
# Returns 0 when the site is current or benignly ahead, 1 otherwise.
report_live_state() {
  local expected="$1" live="$2" target="${3:-}" verdict
  verdict="$(effective_verdict "$expected" "$live" "$target")"
  echo "Live: ${live}. Expected: ${expected}. Verdict: ${verdict}."

  case "$verdict" in
    current)
      echo "Live site is serving main."
      return 0 ;;
    ahead)
      echo "Live site is ahead of ${expected} and still on main. A merge landed while this run was in flight."
      return 0 ;;
    unaffected)
      echo "Live site is behind ${expected}, and nothing it builds from changed in between. It is serving the right bundle."
      return 0 ;;
    behind)
      echo "::error title=Published site is behind::The live site reports ${live}; main is ${expected}."
      echo "Unpublished commits:"
      git log --oneline "${live}..${expected}" 2>/dev/null || echo "  (could not list them)"
      return 1 ;;
    off-main)
      echo "::error title=The live site was published from something that is not main::It reports ${live}, which is a real commit here but is not on main. Somebody published from a branch, or main was rewritten."
      return 1 ;;
    unknown-commit)
      echo "::error title=The live commit is unknown here::The site reports ${live}, which is not in this repository's history."
      return 1 ;;
    unknown-ref)
      echo "::error title=Cannot compare, main does not resolve here::The live site reports ${live}, but this checkout has no origin/main to compare against. That is a broken checkout rather than a verdict about the site, and it is reported as such because reading it as published-from-somewhere-else is exactly the confidently-wrong diagnostic this guard exists to avoid."
      return 1 ;;
    dirty)
      echo "::error title=The live site was built from a modified tree::It reports ${live}. Somebody deployed by hand with uncommitted changes, so what is being served matches no commit."
      return 1 ;;
    unknown-build)
      echo "::error title=The live site cannot say what it was built from::It reports an unknown commit, which is what the build stamps when it runs with no git available. The bundle is real; its provenance is not recorded."
      return 1 ;;
    missing)
      echo "::error title=The version endpoint is not deployed::The site answered 404. The route was lost in a deploy, or the live bundle predates it."
      return 1 ;;
    unreachable)
      echo "::error title=No usable response from the docs site::That covers a transport failure and any status that is neither success nor 404, so a redirect, a 403 from bot management, and a genuinely dead site all land here. curl's own reason is in the log above, and it is the thing to read first."
      return 1 ;;
    unreadable)
      echo "::error title=The version endpoint answered with something else::It returned a 200 that is not the version document."
      return 1 ;;
    *)
      echo "::error title=Unrecognized verdict::describe_live_state returned '${verdict}', which this guard does not handle."
      return 1 ;;
  esac
}

# paths_touch_target <target>   (changed paths, one per line, on stdin)
#
#   0  something it builds from changed, publish it
#   1  nothing it builds from changed, skip
#
# Both lists name what is irrelevant to a target, so an unrecognized path
# publishes. The status page shares the stylesheet, constants and lockfile, so a
# list of "status paths" would miss a shared change and leave it stale.
paths_touch_target() {
  local target="$1" path found=1

  while IFS= read -r path; do
    [ -z "$path" ] && continue

    case "$target" in
      docs)
        case "$path" in
          src/status/*|vite.status.config.ts|wrangler.status.jsonc|tsconfig.status.json)
            continue ;;
        esac ;;
      status)
        # `src/components/` is deliberately absent: the status page imports none of it
        # today, but a later import would leave it stale behind a green run.
        case "$path" in
          content/*|openapi.json|*.md|LICENSE|.github/*|scripts/*|src/routes/*|.agents/*|.claude/*|.codex/*|.githooks/*)
            continue ;;
        esac ;;
      *)
        # A mistake in the workflow must not publish nothing and report success.
        return 0 ;;
    esac

    found=0
  done

  return $found
}

# check_deploy_target <event-name> <ref> <deploy-commit> <tip>
#
#   0  deploy
#   1  refuse loudly, this should not have been attempted
#   2  do not deploy and do not fail: main has moved on, and that run publishes it
check_deploy_target() {
  local event="$1" ref="$2" deploy="$3" tip="$4"

  # `resolve_main_ref` returns the literal ref name when it does not resolve. Without
  # this, a broken checkout would take the "main has moved on" arm: publish nothing
  # and succeed.
  case "$tip" in
    *[!0-9a-f]*|"")
      echo "::error title=Cannot tell whether this is main::The comparison ref did not resolve, so there is no tip to check ${deploy} against. That is a broken checkout rather than a verdict about the commit."
      return 1 ;;
  esac

  if [ "$event" = "workflow_dispatch" ] && [ "$ref" != "refs/heads/main" ] && [ "$deploy" != "$tip" ]; then
    echo "::error title=Publishing is restricted to main::Dispatched from ${ref}, at ${deploy}, while main is at ${tip}. Publishing a branch would put unmerged content on the live site, and the daily check would then report it healthy because it is a real commit."
    return 1
  fi

  if [ "$deploy" != "$tip" ]; then
    # Not an error: a newer merge or a rerun of a superseded run. Deploying this would roll the site back.
    echo "Not publishing ${deploy}: main has moved to ${tip}, and the run carrying that commit publishes it. Deploying this one would roll the site back."
    return 2
  fi

  echo "Publishing ${deploy}, which is main's tip."
  return 0
}
