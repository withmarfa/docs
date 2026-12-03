#!/usr/bin/env bash
# Whether a change can affect `Build and type-check`. Writes code=true|false and
# sync=true|false to GITHUB_OUTPUT; `-` reads NUL-separated paths on stdin and
# prints the `code` answer, and `sync -` prints the `sync` answer.
#
# No `paths` filter in the workflow: a filtered-out run leaves the required check
# pending, while a job skipped by `if:` satisfies it.
#
# Every uncertain case answers true, including a push whose parent has no green run
# of this workflow: a push that skips the build reports success, so classifying
# against a red parent would let a documentation commit make `main` look green.
#
# `content/` is built into the site, so Markdown and MDX there are never skipped.
# `ci-changes.test.sh` pins the rules.
set -euo pipefail

CI_WORKFLOW="ci.yml"

affects() {
  case "$1" in
    # Named one by one: a `*.md` rule would also match `content/**`.
    AGENTS.md | CLAUDE.md | README.md | LICENSE) return 1 ;;
    .agents/* | .claude/* | .codex/* | .githooks/*) return 1 ;;
    .github/ISSUE_TEMPLATE/* | .github/PULL_REQUEST_TEMPLATE.md) return 1 ;;
    *) return 0 ;;
  esac
}

affects_sync() {
  case "$1" in
    scripts/sync-from-marfa.sh | .github/scripts/sync-from-marfa.test.sh | scripts/sync-from-plugins.sh | .github/scripts/sync-from-plugins.test.sh | .github/workflows/ci.yml) return 0 ;;
    *) return 1 ;;
  esac
}

answer() {
  local rule="${1:-affects}" path seen=false
  while IFS= read -r -d '' path; do
    seen=true
    if "${rule}" "${path}"; then
      echo true
      return
    fi
  done
  # An empty diff looks like one that was not read.
  if [[ "${seen}" == true ]]; then echo false; else echo true; fi
}

previous_green() {
  local count
  count="$(gh api "repos/${GITHUB_REPOSITORY:?}/actions/workflows/${CI_WORKFLOW}/runs?head_sha=${BASE}&branch=main&event=push&status=success&per_page=1" \
    --jq .total_count 2>/dev/null)" || return 1
  [[ "${count}" =~ ^[0-9]+$ ]] && ((count > 0))
}

if [[ "${1:-}" == - ]]; then
  answer
  exit
fi
if [[ "${1:-}" == sync && "${2:-}" == - ]]; then
  answer affects_sync
  exit
fi

code=true
sync=true
event="${GITHUB_EVENT_NAME:-}"
if [[ "${event}" == pull_request || "${event}" == push ]]; then
  list="$(mktemp)"
  trap 'rm -f "${list}"' EXIT
  range=("${BASE:-}...${HEAD:-}")
  # A push compares the two trees: the old tip need not be an ancestor.
  if [[ "${event}" == push ]]; then range=("${BASE:-}" "${HEAD:-}"); fi
  if [[ "${BASE:-}" =~ ^[0-9a-f]{40}$ && "${HEAD:-}" =~ ^[0-9a-f]{40}$ && ! "${BASE}" =~ ^0+$ ]] &&
    git diff --name-only --no-renames -z "${range[@]}" -- >"${list}"; then
    code="$(answer <"${list}")"
    sync="$(answer affects_sync <"${list}")"
    if [[ "${event}" == push && "${code}" == false ]] && ! previous_green; then
      echo "The previous commit on main has no green run of ${CI_WORKFLOW}; running the job."
      code=true
      sync=true
    fi
  else
    echo "Could not classify the change; running the job."
  fi
else
  echo "Event '${event}' is not classified; running the job."
fi
echo "code=${code}" "sync=${sync}"
{
  echo "code=${code}"
  echo "sync=${sync}"
} >>"${GITHUB_OUTPUT:-/dev/null}"
