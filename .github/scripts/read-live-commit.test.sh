#!/usr/bin/env bash
# Exercises the publish guard against a real HTTP server and a real git history,
# with `origin/main`, local `main` and `HEAD` deliberately three different commits.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "${here}/read-live-commit.sh"

pass=0; fail=0
check() { # check <label> <expected> <actual>
  if [ "$2" = "$3" ]; then pass=$((pass+1)); printf '  ok    %s\n' "$1"
  else fail=$((fail+1)); printf '  FAIL  %s: expected %s, got %s\n' "$1" "$2" "$(printf '%s' "$3" | head -c 120)"; fi
}

work="$(mktemp -d)"
server_pid=""
cleanup() { [ -n "$server_pid" ] && kill "$server_pid" 2>/dev/null || true; rm -rf "$work"; }
trap cleanup EXIT

# ---------------------------------------------------------------- HTTP cases
# One server, whose reply is whatever `$work/mode` says.
cat > "$work/server.py" <<'PYEOF'
import http.server, os, socketserver, sys
WORK = sys.argv[1]
BODIES = {
    "ok":         (200, "application/json", '{"commit":"1111111111111111111111111111111111111111"}'),
    "dirty":      (200, "application/json", '{"commit":"1111111111111111111111111111111111111111-dirty"}'),
    "nokey":      (200, "application/json", '{"other":"value"}'),
    "nullcommit": (200, "application/json", '{"commit":null}'),
    "html":       (200, "text/html", "<!doctype html><html><body>not json</body></html>"),
    "empty":      (200, "application/json", ""),
    "notfound":   (404, "text/html", "<!doctype html><html><body>no such route</body></html>"),
    "server_err": (500, "application/json", '{"commit":"2222222222222222222222222222222222222222"}'),
    "forbidden":  (403, "text/html", "<html>blocked</html>"),
    "injected":   (200, "application/json", '{"commit":"deadbeef\\n::error title=INJECTED::hi"}'),
    # Eight digits: a five-digit number fails the shape check anyway and proves nothing about the type guard.
    "numeric":    (200, "application/json", '{"commit":12345678}'),
    "object":     (200, "application/json", '{"commit":{"a":1}}'),
    "padded":     (200, "application/json", '{"commit":"  1111111111111111111111111111111111111111  "}'),
    "short_hex":  (200, "application/json", '{"commit":"abc"}'),
}
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        mode = open(os.path.join(WORK, "mode")).read().strip()
        if mode == "redirect":
            self.send_response(302); self.send_header("Location", "/elsewhere"); self.end_headers(); return
        code, ctype, body = BODIES[mode]
        raw = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)
    def log_message(self, *a): pass
class Server(http.server.HTTPServer):
    # Skips the reverse-DNS lookup (no timeout) in `server_bind`, which would read as a broken publish guard.
    def server_bind(self):
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]

srv = Server(("127.0.0.1", 0), H)
# A fixed port would let a concurrent job's server answer this job's requests.
# Written under a temporary name and renamed, so a reader never sees it empty.
tmp = os.path.join(WORK, "port.tmp")
with open(tmp, "w") as fh:
    fh.write(str(srv.server_address[1]))
os.replace(tmp, os.path.join(WORK, "port"))
print(f"fixture listening on {srv.server_address[1]}", file=sys.stderr, flush=True)
srv.serve_forever()
PYEOF

echo ok > "$work/mode"
# Unbuffered and logged, so a bind failure says why.
python3 -u "$work/server.py" "$work" > "$work/server.log" 2>&1 & server_pid=$!
port=""
for _ in $(seq 1 120); do
  if [ -s "$work/port" ]; then port="$(cat "$work/port")"; break; fi
  sleep 0.25
done
if [ -z "$port" ]; then
  echo "  FAIL  the fixture server never bound a port"
  if kill -0 "$server_pid" 2>/dev/null; then
    echo "        the process is still running, so it is stuck before the bind"
  else
    echo "        the process has exited"
  fi
  echo "        --- fixture output ---"
  sed 's/^/        /' "$work/server.log" 2>/dev/null || echo "        (none)"
  exit 1
fi
for _ in $(seq 1 40); do
  curl -s -o /dev/null --max-time 1 "http://127.0.0.1:${port}/version.json" && break || sleep 0.25
done

export DOCS_SITE_URL="http://127.0.0.1:${port}"
live() { echo "$1" > "$work/mode"; read_live_commit; }

check "a valid body returns the commit" "1111111111111111111111111111111111111111" "$(live ok)"
check "a dirty stamp comes back intact"  "1111111111111111111111111111111111111111-dirty" "$(live dirty)"
check "404 is a missing route"           missing     "$(live notfound)"
check "500 is not a missing route"       unreachable "$(live server_err)"
check "403 is not a missing route"       unreachable "$(live forbidden)"
check "a redirect is not a commit"       unreachable "$(live redirect)"
check "200 HTML is unreadable"           unreadable  "$(live html)"
check "200 with no commit key"           unreadable  "$(live nokey)"
check "200 with a null commit"           unreadable  "$(live nullcommit)"
check "an empty 200 body"                unreadable  "$(live empty)"
# A value that is not a commit must not reach the caller; an injected second line would be parsed as a workflow command.
check "a numeric commit is refused"      unreadable  "$(live numeric)"
check "an object commit is refused"      unreadable  "$(live object)"
check "a newline-bearing commit"         unreadable  "$(live injected)"
check "a padded commit is refused"       unreadable  "$(live padded)"

check "a dead port is unreachable" unreachable "$(DOCS_SITE_URL='http://127.0.0.1:9' read_live_commit 2>/dev/null)"
# A transport failure must say why in the job log; folding stderr into the status capture loses the reason.
transport_err="$(DOCS_SITE_URL='http://127.0.0.1:9' read_live_commit 2>&1 >/dev/null)"
check "the failure reason reaches the log" "yes" "$([ -n "$transport_err" ] && echo yes || echo no)"
check "a trailing slash is handled" "1111111111111111111111111111111111111111" \
      "$(echo ok > "$work/mode"; DOCS_SITE_URL="http://127.0.0.1:${port}/" read_live_commit)"

unset DOCS_SITE_URL

# The default target, which every case above overrides through DOCS_SITE_URL.
check "the default host" "https://docs.marfa.so/version.json" "$(live_version_url | sed 's/?cb=.*//')"
check "an override is honored" "http://example.invalid/version.json" \
      "$(DOCS_SITE_URL=http://example.invalid live_version_url | sed 's/?cb=.*//')"
check "the cache-buster is present" "yes" "$(live_version_url | grep -q 'cb=' && echo yes || echo no)"

# ----------------------------------------------------------------- git cases
# The three refs differ on purpose: with them equal, a classifier reading the wrong ref passes.
cd "$work"
git init -q -b main .
git config user.email t@test.invalid; git config user.name t
commit() { git commit -q --allow-empty -m "$1"; git rev-parse HEAD; }

c1="$(commit one)"; c2="$(commit two)"; c3="$(commit three)"; c4="$(commit four)"
git update-ref refs/remotes/origin/main "$c4"   # the remote is ahead of...
git reset -q --hard "$c3"                       # ...local main and HEAD
git checkout -q -b side "$c2"; side="$(commit side)"
git checkout -q main

check "identical is current"                current        "$(describe_live_state "$c3" "$c3")"
check "an earlier commit is behind"         behind         "$(describe_live_state "$c3" "$c1")"
check "a later commit on main is ahead"     ahead          "$(describe_live_state "$c1" "$c3")"
# Dies if the classifier reads HEAD or local main: c4 is on origin/main and not reachable from HEAD.
check "a commit only on origin/main"        ahead          "$(describe_live_state "$c3" "$c4")"
check "an unmerged branch is off-main"      off-main       "$(describe_live_state "$c3" "$side")"
check "an unknown sha"                      unknown-commit "$(describe_live_state "$c3" "$(printf '0%.0s' $(seq 40))")"
check "an unresolvable expected side"       unknown-commit "$(describe_live_state "$(printf 'f%.0s' $(seq 40))" "$c3")"
check "a dirty build"                       dirty          "$(describe_live_state "$c3" "${c1}-dirty")"
check "missing passes through"              missing        "$(describe_live_state "$c3" missing)"
check "unreachable passes through"          unreachable    "$(describe_live_state "$c3" unreachable)"
check "unreadable passes through"           unreadable     "$(describe_live_state "$c3" unreadable)"

# A descendant of the tip that is not on main must not read as "ahead".
git checkout -q -b tip-child "$c4"; tipchild="$(commit "built on the remote tip")"; git checkout -q main
check "a descendant of the remote tip"      off-main       "$(describe_live_state "$c3" "$tipchild")"

# An unresolvable comparison ref is a broken checkout, not evidence that the live commit is off main.
git update-ref -d refs/remotes/origin/main
check "no comparison ref is not off-main"   unknown-ref    "$(describe_live_state "$c3" "$c1")"
check "and resolve_main_ref says so without failing" "origin/main" "$(resolve_main_ref)"
# Restored: the assertions below compare against it.
git update-ref refs/remotes/origin/main "$c4"

# --------------------------------------------- the decision the workflow makes
# Executed, not grepped: a check that a workflow has an arm per verdict passed eight mutations of the YAML.

verdict_exit() { # verdict_exit <expected> <live>  -> "<exit> <first annotation>"
  local out rc
  out="$(report_live_state "$1" "$2" 2>&1)"; rc=$?
  printf '%s %s' "$rc" "$(printf '%s' "$out" | grep -o '::error title=[^:]*' | head -1)"
}

check "current exits 0"        "0 "                                        "$(verdict_exit "$c3" "$c3")"
check "ahead exits 0"          "0 "                                        "$(verdict_exit "$c1" "$c3")"
check "behind exits 1, named"  "1 ::error title=Published site is behind"  "$(verdict_exit "$c3" "$c1")"
check "off-main exits 1"       "1 ::error title=The live site was published from something that is not main" "$(verdict_exit "$c3" "$side")"
check "dirty exits 1"          "1 ::error title=The live site was built from a modified tree" "$(verdict_exit "$c3" "${c1}-dirty")"
check "missing exits 1"        "1 ::error title=The version endpoint is not deployed" "$(verdict_exit "$c3" missing)"
check "unreachable exits 1"    "1 ::error title=No usable response from the docs site" "$(verdict_exit "$c3" unreachable)"
check "an unknown build exits 1" "1 ::error title=The live site cannot say what it was built from" "$(verdict_exit "$c3" unknown)"
check "unreadable exits 1"       "1 ::error title=The version endpoint answered with something else" "$(verdict_exit "$c3" unreadable)"
check "an unknown commit exits 1" "1 ::error title=The live commit is unknown here" "$(verdict_exit "$c3" "$(printf '0%.0s' $(seq 40))")"
saved_main="$(git rev-parse refs/remotes/origin/main)"
git update-ref -d refs/remotes/origin/main
check "an unresolvable ref exits 1" "1 ::error title=Cannot compare, main does not resolve here" "$(verdict_exit "$c3" "$c1")"
git update-ref refs/remotes/origin/main "$saved_main"

# `behind` must name exactly the unpublished commits: `git log` with no range, a one-commit log and a
# symmetric-difference range all satisfy a weaker assertion.
behind_out="$(report_live_state "$c3" "$c1" 2>&1 || true)"
behind_subjects="$(printf '%s' "$behind_out" | sed -n '/Unpublished commits:/,$p' | tail -n +2 | sed 's/^[0-9a-f]* //' | sort | tr '\n' ',')"
check "behind names exactly the unpublished commits" "three,two," "$behind_subjects"
check "behind heads the list" "yes" \
      "$(printf '%s' "$behind_out" | grep -q 'Unpublished commits:' && echo yes || echo no)"
# The reverse direction names nothing.
ahead_out="$(report_live_state "$c1" "$c3" 2>&1 || true)"
check "ahead names no commits" "yes" \
      "$(printf '%s' "$ahead_out" | grep -q 'Unpublished commits:' && echo no || echo yes)"

# On a linear history a two-dot range and a symmetric difference agree; a diverged pair tells them apart.
diverged_out="$(MAIN_REF=refs/heads/side report_live_state "$c3" "$side" 2>&1 || true)"
diverged_subjects="$(printf '%s' "$diverged_out" | sed -n '/Unpublished commits:/,$p' | tail -n +2 | sed 's/^[0-9a-f]* //' | sort | tr '\n' ',')"
check "a diverged live commit is not named as unpublished" "three," "$diverged_subjects"

# The backstop arm is unreachable through the classifier, so make the classifier return something new.
backstop() {
  local out rc
  out="$(
    describe_live_state() { printf 'a-verdict-nobody-wrote-an-arm-for'; }
    report_live_state x y 2>&1
  )"; rc=$?
  printf '%s %s' "$rc" "$(printf '%s' "$out" | grep -o '::error title=[^:]*' | head -1)"
}
check "an unhandled verdict exits 1" "1 ::error title=Unrecognized verdict" "$(backstop)"

# ------------------------------------------------ the publish/refuse decision
target() { # target <event> <ref> <deploy> <tip> -> exit code
  check_deploy_target "$1" "$2" "$3" "$4" >/dev/null 2>&1; echo $?
}
check "the tip publishes"                    0 "$(target workflow_run refs/heads/main "$c3" "$c3")"
check "a superseded commit does not publish" 2 "$(target workflow_run refs/heads/main "$c1" "$c3")"
check "a branch dispatch is refused"         1 "$(target workflow_dispatch refs/heads/side "$side" "$c3")"
check "a main dispatch at the tip publishes" 0 "$(target workflow_dispatch refs/heads/main "$c3" "$c3")"
check "a branch dispatch at the tip publishes" 0 "$(target workflow_dispatch refs/heads/side "$c3" "$c3")"
# An unresolvable tip is a broken checkout, not "main has moved on", which would publish nothing and succeed.
check "an unresolvable tip is refused"       1 "$(target workflow_run refs/heads/main "$c3" "origin/main")"
check "an empty tip is refused"              1 "$(target workflow_run refs/heads/main "$c3" "")"

# The composition the workflow uses: `resolve_main_ref` returns the literal ref name on a broken
# checkout, and checking `expected` before `main_ref` answered "unknown-commit".
saved_ref="$(git rev-parse refs/remotes/origin/main)"
git update-ref -d refs/remotes/origin/main
check "the workflow's own composition reaches unknown-ref" unknown-ref \
      "$(describe_live_state "$(resolve_main_ref)" "$c1")"
git update-ref refs/remotes/origin/main "$saved_ref"

# ------------------------------------------- the contract the helper promises
# "never returns an empty string and never exits non-zero": every call site discards the status.
# The server from the HTTP section, still running: restarting it timed out under load.
export DOCS_SITE_URL="http://127.0.0.1:${port}"
# Proven live, so a silent fixture failure cannot make the assertions below vacuous.
echo ok > "$work/mode"
check "the fixture server is answering" "1111111111111111111111111111111111111111" "$(read_live_commit)"
for mode in ok notfound server_err html nokey short_hex; do
  echo "$mode" > "$work/mode"
  set +e; read_live_commit >/dev/null 2>&1; rc=$?; set -e
  check "read_live_commit exits 0 on ${mode}" 0 "$rc"
done
# `{1,40}` would accept a three-character value as a commit.
echo short_hex > "$work/mode"
check "a short hex commit is refused" unreadable "$(read_live_commit)"
set +e; DOCS_SITE_URL='http://127.0.0.1:9' read_live_commit >/dev/null 2>&1; rc=$?; set -e
check "read_live_commit exits 0 when unreachable" 0 "$rc"
kill "$server_pid" 2>/dev/null || true; server_pid=""
unset DOCS_SITE_URL

# ------------------------------------------------- the workflow calls into it
# Presence, not behavior: this catches the workflow being rewired.
cd "$here/../.."
workflow=".github/workflows/publish.yml"
if [ ! -f "$workflow" ]; then
  # Reporting green because the file moved would hide the only workflow coverage.
  fail=$((fail+1)); printf '  FAIL  %s does not exist\n' "$workflow"
else
  # The step-level `if:` conditions are GitHub expressions and cannot be evaluated here. A parse error
  # would take every publish and check job down at once, so the file is parsed with the `yaml` package Vite ships.
  if node -e "
    const {parse} = require('yaml');
    const fs = require('fs');
    const doc = parse(fs.readFileSync('$workflow', 'utf8'));
    if (!doc || !doc.jobs) throw new Error('no jobs block');
    for (const j of ['publish','publish-status','check','check-status']) {
      if (!doc.jobs[j]) throw new Error('missing job: ' + j);
    }
  " 2>/dev/null; then
    pass=$((pass+1)); printf '  ok    the workflow parses and has a publish and a check per target\n'
  else
    fail=$((fail+1)); printf '  FAIL  the workflow does not parse, or has lost one of its four jobs\n'
  fi

  # Comments are stripped, so a comment naming a function is not a call, once into a variable and matched with a glob, not `sed | grep -q`:
  # under `pipefail`, `grep -q` exits early, `sed` dies on EPIPE and the assertion fails when the
  # function is present, racing on file size and machine speed.
  workflow_body="$(sed 's/#.*//' "$workflow")"
  for fn in report_live_state check_deploy_target resolve_main_ref read_live_commit target_needs_publish; do
    if [[ $workflow_body == *"$fn"* ]]; then
      pass=$((pass+1)); printf '  ok    the workflow calls %s\n' "$fn"
    else
      fail=$((fail+1)); printf '  FAIL  the workflow no longer calls %s outside a comment\n' "$fn"
    fi
  done
fi

# Each Worker publishes only when something it builds from changed, so one can be legitimately behind.
echo
echo "report_live_state, target-aware"

paths_repo="$work/paths"
mkdir -p "$paths_repo"
prev_dir="$PWD"
cd "$paths_repo"
git init -q -b main .
git config user.email t@test.invalid; git config user.name t
mkdir -p content/docs src/status/lib src/styles

file_commit() { # file_commit <path> <message>
  mkdir -p "$(dirname "$1")"; echo "$2" > "$1"
  git add -A; git commit -q -m "$2"; git rev-parse HEAD
}

p0="$(file_commit content/docs/intro.mdx base)"
p_docs="$(file_commit content/docs/intro.mdx "a docs page")"
p_status="$(file_commit src/status/lib/state.ts "the status source")"
p_shared="$(file_commit src/styles/app.css "the shared stylesheet")"
git update-ref refs/remotes/origin/main "$p_shared"

target_verdict() { # target_verdict <expected> <live> <target> -> "<exit> <verdict word>"
  local out rc
  out="$(report_live_state "$1" "$2" "$3" 2>&1)"; rc=$?
  printf '%s %s' "$rc" "$(printf '%s' "$out" | sed -n 's/.*Verdict: \([a-z-]*\)\..*/\1/p' | head -1)"
}

check "docs behind a status-only commit is not a finding" \
  "0 unaffected" "$(target_verdict "$p_status" "$p_docs" docs)"
check "status behind that same commit is a finding" \
  "1 behind" "$(target_verdict "$p_status" "$p_docs" status)"

check "status behind a docs-only commit is not a finding" \
  "0 unaffected" "$(target_verdict "$p_docs" "$p0" status)"
check "docs behind that same commit is a finding" \
  "1 behind" "$(target_verdict "$p_docs" "$p0" docs)"

# A shared file reaches both targets.
check "docs behind a shared change is a finding" \
  "1 behind" "$(target_verdict "$p_shared" "$p_status" docs)"
check "status behind a shared change is a finding" \
  "1 behind" "$(target_verdict "$p_shared" "$p_status" status)"

# Without a target the refinement cannot apply.
check "no target named still reports behind" \
  "1 behind" "$(target_verdict "$p_status" "$p_docs" "")"

check "current is unaffected by the refinement" \
  "0 current" "$(target_verdict "$p_shared" "$p_shared" docs)"
check "a commit this repository does not know is still unknown" \
  "1 unknown-commit" "$(target_verdict "$p_shared" "$(printf '0%.0s' $(seq 40))" docs)"

cd "$prev_dir"

# ------------------------------------------------------- which target to publish
# Skipping a target publishes nothing, succeeds, and leaves a stale site behind a green run.
echo
echo "paths_touch_target"

touches() { printf '%s\n' "$@" | paths_touch_target "$1" >/dev/null; }
verdict() { # verdict <target> <path>...
  local target="$1"; shift
  if printf '%s\n' "$@" | paths_touch_target "$target"; then printf 'publish'; else printf 'skip'; fi
}

check "docs: a content page publishes the docs site" publish "$(verdict docs content/docs/build/x.mdx)"
check "docs: the status source does not" skip "$(verdict docs src/status/lib/state.ts)"
check "docs: the status configs do not" skip "$(verdict docs vite.status.config.ts wrangler.status.jsonc tsconfig.status.json)"
check "docs: a mixed change publishes it" publish "$(verdict docs src/status/lib/state.ts content/docs/x.mdx)"

check "status: its own source publishes it" publish "$(verdict status src/status/lib/state.ts)"
check "status: a content page does not" skip "$(verdict status content/docs/build/x.mdx)"
check "status: a docs route does not" skip "$(verdict status src/routes/mcp.ts)"
check "status: a component publishes it, since a later import would reach the bundle" publish "$(verdict status src/components/status-indicator.tsx)"
check "status: a workflow change does not" skip "$(verdict status .github/workflows/publish.yml)"
check "status: the spec does not" skip "$(verdict status openapi.json)"
check "status: agent instructions do not" skip "$(verdict status AGENTS.md .agents/skills/x/SKILL.md .claude/settings.json .codex/config.toml .githooks/pre-push)"
check "status: an agent directory beside its source publishes it" publish "$(verdict status .claude/settings.json src/status/lib/state.ts)"

# The shared surface: a list of "what belongs to status" would miss each of these.
check "status: the shared stylesheet publishes it" publish "$(verdict status src/styles/app.css)"
check "status: the shared constants publish it"    publish "$(verdict status src/lib/shared.ts)"
check "status: the lockfile publishes it"          publish "$(verdict status pnpm-lock.yaml)"
check "status: the base tsconfig publishes it"     publish "$(verdict status tsconfig.json)"
check "status: the build constants publish it"       publish "$(verdict status src/build-info.d.ts)"

check "docs: an empty diff skips"   skip "$(verdict docs '')"
check "status: an empty diff skips" skip "$(verdict status '')"

# A target name the workflow never passes must not resolve to "publish nothing" and report success.
check "an unknown target publishes rather than silently skipping" publish "$(verdict typo content/docs/x.mdx)"

# ------------------------------------------- the publish job's whole decision
# Against a real history: leaving out the ancestry arm wedges a target permanently.
echo
echo "target_needs_publish"

cd "$paths_repo"

# Identical to the tip: what a squash merge leaves after a hand-deploy from the branch.
git checkout -q -b handbuilt "$p_status"
p_branch="$(file_commit src/styles/app.css "the shared stylesheet, from a branch")"
git checkout -q main

decision() { # decision <target> <live> <deploy> -> publish|skip
  if target_needs_publish "$1" "$2" "$3"; then printf 'publish'; else printf 'skip'; fi
}

check "publishes when its own paths changed" \
  publish "$(decision status "$p_docs" "$p_status")"
check "skips when only the other target changed" \
  skip "$(decision status "$p0" "$p_docs")"
check "skips when nothing it builds from changed" \
  skip "$(decision docs "$p_status" "$p_status")"

check "publishes when the site is unreachable" \
  publish "$(decision docs unreachable "$p_shared")"
check "publishes when the route is missing"    \
  publish "$(decision docs missing "$p_shared")"
check "publishes when the build was dirty"     \
  publish "$(decision docs "${p_docs}-dirty" "$p_shared")"
check "publishes when the commit is unknown here" \
  publish "$(decision docs "$(printf '0%.0s' $(seq 40))" "$p_shared")"

# The wedge: the diff is empty, so a path-only gate skips forever.
check "publishes when the live commit is not in the history being deployed" \
  publish "$(decision docs "$p_branch" "$p_shared")"
check "and does so for either target" \
  publish "$(decision status "$p_branch" "$p_shared")"

cd "$prev_dir"

printf '\nread-live-commit: %d passed, %d failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
