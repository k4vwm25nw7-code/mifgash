#!/usr/bin/env bash
# Parallel lane runner (GitHub Actions, .github/workflows/queue-lane.yml).
# Runs ONE brief from night-queue/lanes/<name>.md, like run.sh does for pending/,
# then moves it to night-queue/done/. run.sh is not touched (the main lane may be running).
# Engine: LANE_ENGINE=claude|cursor. A Claude lane that hits a usage limit falls back to Cursor.
set -uo pipefail
BRIEF_TIMEOUT="${BRIEF_TIMEOUT:-100m}"
Q=night-queue
name="${LANE_BRIEF:?LANE_BRIEF required}"
name="${name%.md}"; name="${name##*/}"
brief="$Q/lanes/$name.md"
ENGINE="${LANE_ENGINE:-claude}"
source "$(dirname "$0")/limit.sh"
WORK="$(mktemp -d)"
GIT=(git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com")

CI_NOTE='You run unattended in GitHub Actions (Ubuntu, no display, system Chrome and Playwright WebKit installed, gh authenticated, no box paths). Specs the brief mentions under /workspace live in docs/proposals/ in the repo. A merge made from Actions does not trigger the deploy workflow, so after merging to main run: gh workflow run deploy.yml --ref main, then watch that run until it finishes. Before merging any PR, run the independent checks on its branch: gh workflow run pr-checks.yml --ref <branch>, find that run with gh run list --workflow pr-checks.yml --branch <branch> --limit 1, watch it with gh run watch --exit-status, and merge only if it passed (if it failed, fix and rerun).

PARALLEL LANES: other queue lanes and the main night queue are working at the same time and push to main. Right before every merge: git fetch origin, rebase your branch on origin/main and resolve conflicts. If you add a migration, renumber it to the next free number in supabase/migrations on the latest origin/main right before merge (other lanes may have taken the number you picked), update any reference to the file name, and rerun pr-checks after the rebase. If pushing result commits to main is rejected, pull --rebase and retry. Tests must clean up their own test users; never modify or delete tutor profile 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa. Use a unique test-user email prefix for this brief so parallel test runs do not delete each other users. The merge rule in the brief still applies: merge only when green and migrations are purely additive; changes to existing RLS, auth or permissions stay as open PRs.'

push_main() {
  for _ in 1 2 3 4 5; do
    git push -q origin HEAD:main && return 0
    git pull -q --rebase origin main
    sleep 5
  done
  return 1
}

git fetch -q origin && git checkout -q -f -B main origin/main
if [[ ! -f "$brief" ]]; then echo "brief $brief not found on main"; exit 1; fi
cp "$brief" "$WORK/brief"
prompt="$CI_NOTE

$(cat "$WORK/brief")"
model=opus
grep -qi '^MODEL: *sonnet' "$WORK/brief" && model=sonnet
start=$(date +%s)
used="$ENGINE"
while :; do
  git fetch -q origin && git checkout -q -f -B "lane/$name" origin/main && git clean -fdq
  if [[ "$used" == cursor ]]; then
    timeout --kill-after=60 "$BRIEF_TIMEOUT" cursor-agent -p --force --trust --model grok-4.7-medium --output-format json "$prompt" \
      > "$WORK/out.json" 2> "$WORK/err" < /dev/null
  else
    timeout --kill-after=60 "$BRIEF_TIMEOUT" claude -p --model "$model" --permission-mode acceptEdits --allowedTools "Bash" --max-turns 200 \
      --output-format json "$prompt" > "$WORK/out.json" 2> "$WORK/err" < /dev/null
  fi
  rc=$?
  if (( rc == 124 || rc == 137 )); then status=timeout; break; fi
  kind="$(limit_kind "$WORK/out.json" "$WORK/err")"
  if [[ -n "$kind" ]]; then
    if [[ "$used" == claude && -n "${CURSOR_API_KEY:-}" ]]; then
      echo "$name: Claude usage limit ($kind), falling back to Cursor"; used=cursor; continue
    fi
    status=limit; break
  fi
  if ! jq -e '.type == "result"' "$WORK/out.json" > /dev/null 2>&1; then status=infra; break; fi
  status=$(jq -r '.subtype' "$WORK/out.json"); break
done
minutes=$(( ($(date +%s) - start) / 60 ))

if [[ "$status" == timeout || "$status" == limit || "$status" == infra ]]; then
  result="Not finished ($status, $used) after $minutes min; left in night-queue/lanes/."$'\n'"$(tail -c 600 "$WORK/err")"
  finished=no
else
  result="$(jq -r --arg m "$minutes" --arg e "$used" '"Status: \(.subtype), engine: $e, turns: \(.num_turns // "n/a"), cost: \(if .total_cost_usd then "$\(.total_cost_usd)" else "n/a" end), \($m) min\n\n" + ((.result // "") | .[-2500:])' "$WORK/out.json")"
  finished=yes
fi
printf '## Lane %s (%s min, %s, %s)\n%s\n' "$name" "$minutes" "$status" "$used" "$result" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
echo "$name: $status ($used, $minutes min)"

git fetch -q origin && git checkout -q -f -B main origin/main && git clean -fdq
if [[ "$finished" == yes ]]; then
  # The brief may have been moved meanwhile; take it from wherever it is on main.
  src="$brief"; [[ -f "$src" ]] || src="$Q/pending/$name.md"
  mkdir -p $Q/done
  { cat "$WORK/brief"; printf '\n\n---\n## Result (%s, lane, %s)\n%s\n' "$(TZ=Asia/Jerusalem date '+%F %H:%M')" "$used" "$result"; } > "$Q/done/$name.md"
  git add "$Q/done/$name.md"
  [[ -f "$src" ]] && git rm -q -f "$src"
  "${GIT[@]}" commit -q -m "Lane: $name ($status, $used)"
  push_main || echo "warning: could not push result of $name"
  exit 0
fi
exit 1
