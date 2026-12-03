#!/usr/bin/env bash
# Whether the checker is still writing. Sourced by the Publish workflow and
# driven by `check-store-freshness.test.sh`. Every failure is a word, not an exit
# code: under `bash -e`, `VALUE="$(curl ... | jq ...)"` takes jq's status and
# would kill the calling step on the transient it exists to report.
#
#   <epoch>      the store's own `updatedAt`
#   empty        the endpoint answered, and says it has no data at all
#   unreachable  no usable response
#   unreadable   a 2xx whose body is not the status document

# The checker writes at most once per `kvWriteCooldownMinutes` (unset, so three).
# Three intervals is the threshold, derived so the two move together.
STORE_WRITE_INTERVAL_SECONDS="${STORE_WRITE_INTERVAL_SECONDS:-180}"
STORE_MAX_AGE_SECONDS=$((STORE_WRITE_INTERVAL_SECONDS * 3))

store_data_url() {
  local base
  # The status host: `/api/data` exists only there.
  base="${STATUS_SITE_URL:-https://status.marfa.so}"
  # The endpoint sets a 30-second `max-age`; a freshness check must not be answered from a cache.
  printf '%s/api/data?cb=%s-%s' "${base%/}" "${GITHUB_RUN_ID:-$$}" "${RANDOM:-0}"
}

read_store_updated_at() {
  local url body code tmp value

  url="$(store_data_url)"
  tmp="$(mktemp)"
  # No `--fail`, which discards the body that tells an empty store from a dead one;
  # no `--location`, because a redirect is a real answer.
  code="$(curl --silent --show-error --max-time 20 --write-out '%{http_code}' \
            --output "$tmp" "$url")" || code=''
  if ! printf '%s' "$code" | grep -Eq '^[0-9]{3}$'; then
    rm -f "$tmp"; printf 'unreachable'; return 0
  fi

  body="$(cat "$tmp")"; rm -f "$tmp"

  case "$code" in
    2*) ;;
    # An empty store answers 500 with `{"error": ...}`; that must not read as "the site is down".
    500)
      if printf '%s' "$body" | jq -e 'has("error")' >/dev/null 2>&1; then
        printf 'empty'; return 0
      fi
      printf 'unreachable'; return 0 ;;
    *) printf 'unreachable'; return 0 ;;
  esac

  value="$(printf '%s' "$body" \
    | jq -r 'if (.updatedAt | type) == "number" then (.updatedAt | floor) else empty end' 2>/dev/null)" \
    || value=''

  # The line count is checked first: `grep -E '^...$'` anchors per line, so a value
  # whose first line is a number would carry a second line into `::error`, which
  # the runner parses as a workflow command.
  if [ "$(printf '%s' "$value" | wc -l | tr -d ' ')" != "0" ] \
     || ! printf '%s' "$value" | grep -Eq '^[0-9]+$'; then
    printf 'unreadable'; return 0
  fi
  printf '%s' "$value"
}

# describe_store_age <value> <now>: one word.
#
#   fresh           written within the window
#   stale           the checker has stopped writing
#   ahead-of-clock  stamped in the future by more than one write interval
#   empty / unreachable / unreadable  passed straight through
describe_store_age() {
  local value="$1" now="$2" age

  case "$value" in
    *[!0-9]*|"") printf '%s' "$value"; return 0 ;;
  esac

  age=$((now - value))

  # Slightly ahead is two clocks disagreeing; well ahead is a broken clock, which `fresh` would hide.
  if [ "$age" -lt "-${STORE_WRITE_INTERVAL_SECONDS}" ]; then
    printf 'ahead-of-clock'; return 0
  fi
  if [ "$age" -le "$STORE_MAX_AGE_SECONDS" ]; then
    printf 'fresh'; return 0
  fi
  printf 'stale'
}

# report_store_age <value> <now>: returns 0 only when the store is being written.
report_store_age() {
  local value="$1" now="$2" verdict age
  verdict="$(describe_store_age "$value" "$now")"
  echo "Store: ${value}. Verdict: ${verdict}."

  case "$verdict" in
    fresh)
      age=$((now - value))
      echo "The checker wrote ${age}s ago, inside the ${STORE_MAX_AGE_SECONDS}s window."
      return 0 ;;
    stale)
      age=$((now - value))
      echo "::error title=The checker has stopped writing::The status page is serving data ${age}s old, past the ${STORE_MAX_AGE_SECONDS}s window. Every monitor still reads operational because the page renders what the store last held, so nothing else reports this."
      return 1 ;;
    empty)
      echo "::error title=The store holds no data::The endpoint answered, and says it has nothing. The page renders as though nothing has ever been checked."
      return 1 ;;
    ahead-of-clock)
      echo "::error title=The store is stamped in the future::It reports ${value}, which is ahead of this runner's clock by more than one write interval. One of the two clocks is wrong, and freshness cannot be judged until it is known which."
      return 1 ;;
    unreachable)
      echo "::error title=No usable response from the status endpoint::That covers a transport failure and any status that is neither success nor a 500 naming an empty store. curl's own reason is in the log above."
      return 1 ;;
    unreadable)
      echo "::error title=The status endpoint answered with something else::It returned a 200 whose body carries no numeric updatedAt."
      return 1 ;;
    *)
      echo "::error title=Unrecognized verdict::describe_store_age returned '${verdict}', which this guard does not handle."
      return 1 ;;
  esac
}
