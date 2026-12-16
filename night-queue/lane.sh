#!/usr/bin/env bash
# Parallel lane runner (.github/workflows/queue-lane.yml). Runs ONE brief from
# night-queue/lanes/<name>.md with the engine given by the supervisor, records the
# attempt in night-queue/state/<name>.json and moves the brief to done/ when it finishes.
# A failed attempt stays in lanes/; queue-supervisor.yml retries it or gives up.
# run.sh (main night queue) is separate and untouched.
set -uo pipefail
Q=night-queue
name="${LANE_BRIEF:?LANE_BRIEF required}"; name="${name%.md}"; name="${name##*/}"
ENGINE="${LANE_ENGINE:-claude}"
BUDGET_MIN="${LANE_BUDGET_MIN:-100}"
source "$(dirname "$0")/limit.sh"
WORK="$(mktemp -d)"
STATE="$Q/state/$name.json"
LIMIT_FILE="$Q/state/claude-limited-until"
GIT=(git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com")
now() { date +%s; }
stamp() { date -u +%FT%TZ; }

CI_NOTE='You run unattended in GitHub Actions (Ubuntu, no display, system Chrome and Playwright WebKit installed, gh authenticated, no box paths). Specs the brief mentions under /workspace live in docs/proposals/ in the repo. A merge made from Actions does not trigger the deploy workflow, so after merging to main run: gh workflow run deploy.yml --ref main, then watch that run until it finishes. Before merging any PR, run the independent checks on its branch: gh workflow run pr-checks.yml --ref <branch>, find that run with gh run list --workflow pr-checks.yml --branch <branch> --limit 1, watch it with gh run watch --exit-status, and merge only if it passed (if it failed, fix and rerun).

PARALLEL LANES: other queue lanes are working at the same time and push to main. Right before every merge: git fetch origin, rebase your branch on origin/main and resolve conflicts. If you add a migration, renumber it to the next free number in supabase/migrations on the latest origin/main right before merge (other lanes may have taken the number you picked), update any reference to the file name, and rerun pr-checks after the rebase. Tests must clean up their own test users; never modify or delete tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Use a unique test-user email prefix for this brief so parallel test runs do not delete each other users. The merge rule in the brief still applies: merge only when green and migrations are purely additive; changes to existing RLS, auth or permissions stay as open PRs. Put the line "Brief: '"$name"'" in the body of every PR you open. Do not edit anything under night-queue/.'

# commit_main <message> <function>: apply <function> on a fresh origin/main, commit, push.
# Re-applies from scratch on a push race, so parallel lanes never clobber each other.
commit_main() {
  local msg="$1" fn="$2"
  for _ in 1 2 3 4 5 6 7 8; do
    git fetch -q origin && git checkout -q -f -B main origin/main && git clean -fdq
    "$fn" || return 1
    git add -A "$Q"
    git diff --cached --quiet && return 0
    "${GIT[@]}" commit -q -m "$msg"
    git push -q origin HEAD:main && return 0
    sleep $(( RANDOM % 10 + 3 ))
  done
  echo "warning: could not push: $msg"; return 1
}

set_state() { # set_state <jq filter> [jq args...]
  local f="$1"; shift
  mkdir -p "$Q/state"
  [[ -f "$STATE" ]] || echo '{"attempts":0}' > "$STATE"
  jq "$@" --arg t "$(stamp)" "$f | .updated=\$t" "$STATE" > "$WORK/state" && mv "$WORK/state" "$STATE"
}

start_attempt() {
  [[ -f "$Q/lanes/$name.md" && ! -f "$Q/done/$name.md" ]] || return 1
  PREV_ENGINE="$(jq -r '.engine // ""' "$STATE" 2>/dev/null)"
  PREV_REASON="$(jq -r '.reason // ""' "$STATE" 2>/dev/null)"
  set_state '.attempts=((.attempts // 0)+1) | .status="running" | .engine=$e | .run_id=$r | .reason=""' \
    --arg e "$ENGINE" --arg r "${GITHUB_RUN_ID:-local}"
  ATTEMPT="$(jq -r '.attempts' "$STATE")"
  cp "$Q/lanes/$name.md" "$WORK/brief"
}

if ! commit_main "Lane: start $name ($ENGINE)" start_attempt; then
  echo "$name is not in lanes/ (or already done); nothing to do"; exit 0
fi

limited_until() { grep -oE '^[0-9]+' "$LIMIT_FILE" 2>/dev/null | head -1 || true; }
lu="$(limited_until)"
used="$ENGINE"
if [[ "$used" == claude && -n "$lu" ]] && (( lu > $(now) )); then
  echo "$name: Claude is limited until $(date -u -d "@$lu" +%FT%TZ), using Cursor"; used=cursor
fi

# reset_epoch: when the Claude limit resets, from its message; 1 h from now if unknown.
reset_epoch() {
  local text t when
  text="$(jq -r '.result // empty' "$WORK/out.json" 2>/dev/null | head -c 500; tail -c 2000 "$WORK/err" 2>/dev/null)"
  t="$(grep -oE '\|[0-9]{10}' <<< "$text" | head -1 | tr -d '|')"
  if [[ -z "$t" ]]; then
    when="$(grep -oiE 'resets( at)? [^.|]{1,40}' <<< "$text" | head -1 | sed -E 's/^[Rr]esets( at)? //')"
    local tz="UTC"; [[ "$when" =~ \(([A-Za-z_/+-]+)\) ]] && tz="${BASH_REMATCH[1]}"
    when="$(sed -E 's/\(.*//' <<< "$when")"
    [[ -n "$when" ]] && t="$(TZ="$tz" date -d "$when" +%s 2>/dev/null || true)"
    [[ -n "$t" ]] && (( t <= $(now) )) && t=$(( t + 86400 ))
  fi
  [[ -z "$t" ]] && t=$(( $(now) + 3600 ))
  (( t > $(now) + 7*86400 )) && t=$(( $(now) + 7*86400 ))
  echo "$t"
}
mark_limited() { mkdir -p "$Q/state"; printf '%s %s\n' "$LIMIT_UNTIL" "$(date -u -d "@$LIMIT_UNTIL" +%FT%TZ)" > "$LIMIT_FILE"; }

prompt="$CI_NOTE"
if (( ATTEMPT > 1 )); then
  prompt="$prompt

RETRY NOTE: this is attempt $ATTEMPT for this brief. The previous attempt (${PREV_ENGINE:-unknown engine}) did not finish: ${PREV_REASON:-unknown reason}. First look for its work (open PRs whose body has \"Brief: $name\", recent branches, gh pr list --state all --limit 20) and continue from it instead of starting over; never open a duplicate PR."
fi
prompt="$prompt

$(cat "$WORK/brief")"
model=opus
grep -qi '^MODEL: *sonnet' "$WORK/brief" && model=sonnet

start=$(now)
deadline=$(( start + BUDGET_MIN * 60 ))
while :; do
  left=$(( (deadline - $(now)) / 60 ))
  if (( left < 5 )); then status=timeout; break; fi
  git fetch -q origin && git checkout -q -f -B "lane/$name" origin/main && git clean -fdq
  if [[ "$used" == cursor ]]; then
    timeout --kill-after=60 "${left}m" cursor-agent -p --force --trust --model grok-4.7-medium --output-format json "$prompt" \
      > "$WORK/out.json" 2> "$WORK/err" < /dev/null
  else
    timeout --kill-after=60 "${left}m" claude -p --model "$model" --permission-mode acceptEdits --allowedTools "Bash" --max-turns 200 \
      --output-format json "$prompt" > "$WORK/out.json" 2> "$WORK/err" < /dev/null
  fi
  rc=$?
  if (( rc == 124 || rc == 137 )); then status=timeout; break; fi
  kind="$(limit_kind "$WORK/out.json" "$WORK/err")"
  if [[ -n "$kind" ]]; then
    if [[ "$used" == claude ]]; then
      LIMIT_UNTIL="$(reset_epoch)"
      echo "$name: Claude usage limit ($kind) until $(date -u -d "@$LIMIT_UNTIL" +%FT%TZ); switching to Cursor"
      commit_main "Queue: Claude limited until $(date -u -d "@$LIMIT_UNTIL" +%FT%TZ)" mark_limited
      used=cursor; continue
    fi
    status=limit; break
  fi
  if ! jq -e '.type == "result"' "$WORK/out.json" > /dev/null 2>&1; then status=infra; break; fi
  status="$(jq -r '.subtype' "$WORK/out.json")"; break
done
minutes=$(( ($(now) - start) / 60 ))
echo "$name: $status ($used, $minutes min, attempt $ATTEMPT)"
[[ "$status" != success ]] && { echo "--- stderr tail"; tail -c 1500 "$WORK/err" 2>/dev/null; }

if [[ "$status" == success ]]; then
  result="$(jq -r --arg m "$minutes" --arg e "$used" '"Status: \(.subtype), engine: \($e), turns: \(.num_turns // "n/a"), cost: \(if .total_cost_usd then "$\(.total_cost_usd)" else "n/a" end), \($m) min\n\n" + ((.result // "") | .[-2500:])' "$WORK/out.json")"
else
  result="Not finished: $status ($used, $minutes min, attempt $ATTEMPT)."
fi
printf '## Lane %s (%s, %s, %s min)\n%s\n' "$name" "$status" "$used" "$minutes" "$result" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"

finish_done() {
  mkdir -p "$Q/done"
  { cat "$WORK/brief"; printf '\n\n---\n## Result (%s, lane, %s, attempt %s)\n%s\n' "$(TZ=Asia/Jerusalem date '+%F %H:%M')" "$used" "$ATTEMPT" "$result"; } > "$Q/done/$name.md"
  rm -f "$Q/lanes/$name.md" "$Q/pending/$name.md"
  set_state '.status="done" | .engine=$e | .reason=""' --arg e "$used"
}
finish_failed() {
  set_state '.status="failed" | .engine=$e | .reason=$r' --arg e "$used" --arg r "$status after $minutes min"
}

if [[ "$status" == success ]]; then
  commit_main "Lane: $name (success, $used)" finish_done; exit 0
fi
commit_main "Lane: $name ($status, $used, attempt $ATTEMPT)" finish_failed
exit 1
