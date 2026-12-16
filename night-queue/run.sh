#!/usr/bin/env bash
# Night queue runner (GitHub Actions). Runs each night-queue/pending/*.md brief with
# Claude Code (ENGINE=claude, default) or the Cursor CLI (ENGINE=cursor), in name
# order, then moves it to night-queue/done/ with its result.
# On a usage limit it waits 30 minutes and retries while time remains; a weekly limit
# stops the queue at once. A brief that did not finish stays in pending/.
set -uo pipefail
BRIEF_TIMEOUT="${BRIEF_TIMEOUT:-100m}"

Q=night-queue
ENGINE="${ENGINE:-claude}"
source "$(dirname "$0")/limit.sh"
WORK="$(mktemp -d)"
SUMMARY="$WORK/summary.md"
LIMIT_WAIT=1800
deadline=$(( $(date +%s) + ${QUEUE_MAX_MINUTES:-330} * 60 ))
GIT=(git -c user.name="k4vwm25nw7-code" -c user.email="k4vwm25nw7@private.icloud.com")

CI_NOTE='You run unattended in GitHub Actions (Ubuntu, no display, system Chrome and Playwright WebKit installed, gh authenticated, no box paths). Specs the brief mentions under /workspace live in docs/proposals/ in the repo. A merge made from Actions does not trigger the deploy workflow, so after merging to main run: gh workflow run deploy.yml --ref main, then watch that run until it finishes. Before merging any PR, run the independent checks on its branch: gh workflow run pr-checks.yml --ref <branch>, find that run with gh run list --workflow pr-checks.yml --branch <branch> --limit 1, watch it with gh run watch --exit-status, and merge only if it passed (if it failed, fix and rerun).'

push_main() {
  for _ in 1 2 3; do
    git push -q origin HEAD:main && return 0
    git pull -q --rebase origin main
  done
  return 1
}

echo "# Night queue $(TZ=Asia/Jerusalem date '+%F %H:%M') (Asia/Jerusalem)" > "$SUMMARY"
stopped=""

for brief in $(ls $Q/pending/*.md 2>/dev/null | sort); do
  n=$(basename "$brief" .md)
  cp "$brief" "$WORK/$n.brief"

  if [[ -n "$(gh pr list --state all --head "night/$n" --json number --jq '.[].number')" ]]; then
    status=skipped; minutes=0; result="Skipped: a PR from night/$n already exists."
  else
    prompt="$CI_NOTE

$(cat "$WORK/$n.brief")"
    model=opus
    grep -qi '^MODEL: *sonnet' "$WORK/$n.brief" && model=sonnet
    start=$(date +%s)
    while :; do
      git fetch -q origin && git checkout -q -f -B "night/$n" origin/main && git clean -fdq
      if [[ "$ENGINE" == cursor ]]; then
        timeout --kill-after=60 "$BRIEF_TIMEOUT" cursor-agent -p --force --trust --model grok-4.7-medium --output-format json "$prompt" \
          > "$WORK/$n.json" 2> "$WORK/$n.err" < /dev/null
      else
        timeout --kill-after=60 "$BRIEF_TIMEOUT" claude -p --model "$model" --permission-mode acceptEdits --allowedTools "Bash" --max-turns 200 \
          --output-format json "$prompt" > "$WORK/$n.json" 2> "$WORK/$n.err" < /dev/null
      fi
      rc=$?
      if (( rc == 124 || rc == 137 )); then status=timeout; break; fi
      kind="$(limit_kind "$WORK/$n.json" "$WORK/$n.err")"
      if [[ "$kind" == weekly ]]; then status=limit; break; fi
      if [[ -n "$kind" ]]; then
        if (( $(date +%s) + LIMIT_WAIT + 600 > deadline )); then status=limit; break; fi
        echo "$n: usage limit, waiting 30 min"; sleep "$LIMIT_WAIT"; continue
      fi
      if ! jq -e '.type == "result"' "$WORK/$n.json" > /dev/null 2>&1; then status=infra; break; fi
      status=$(jq -r '.subtype' "$WORK/$n.json"); break
    done
    minutes=$(( ($(date +%s) - start) / 60 ))
    if [[ "$status" == timeout ]]; then
      # A hung agent must not eat the night: note it, leave the brief in pending, go on.
      printf '\n## %s\nTimed out after %s min (%s); left in pending (a rerun skips it if its PR exists).\n' "$n" "$minutes" "$ENGINE" >> "$SUMMARY"
      continue
    fi
    if [[ "$status" == limit || "$status" == infra ]]; then
      printf '\n## %s\nNot finished (%s, %s) after %s min; left in pending.\n' "$n" "$status" "$ENGINE" "$minutes" >> "$SUMMARY"
      tail -c 600 "$WORK/$n.err" | sed 's/^/    /' >> "$SUMMARY"
      stopped=$status; break
    fi
    result="$(jq -r --arg m "$minutes" --arg e "$ENGINE" '"Status: \(.subtype), engine: $e, turns: \(.num_turns // "n/a"), cost: \(if .total_cost_usd then "$\(.total_cost_usd)" else "n/a" end), \($m) min\n\n" + ((.result // "") | .[-2500:])' "$WORK/$n.json")"
  fi
  printf '\n## %s (%s min, %s, %s)\n%s\n' "$n" "$minutes" "$status" "$ENGINE" "$result" >> "$SUMMARY"

  git fetch -q origin && git checkout -q -f -B main origin/main && git clean -fdq
  mkdir -p $Q/done
  { cat "$WORK/$n.brief"; printf '\n\n---\n## Result (%s)\n%s\n' "$(TZ=Asia/Jerusalem date '+%F %H:%M')" "$result"; } > "$Q/done/$n.md"
  git rm -q -f "$brief" && git add "$Q/done/$n.md"
  "${GIT[@]}" commit -q -m "Night queue: $n ($status)"
  push_main || echo "warning: could not push result of $n"
done

[[ -n "$stopped" ]] && printf '\nStopped early (%s). Remaining briefs stay in pending.\n' "$stopped" >> "$SUMMARY"
git fetch -q origin && git checkout -q -f -B main origin/main && git clean -fdq
[[ -z "$(ls $Q/pending/*.md 2>/dev/null)" ]] && printf '\nQueue empty.\n' >> "$SUMMARY"
cat "$SUMMARY" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
cp "$SUMMARY" $Q/last-summary.md
git add $Q/last-summary.md
"${GIT[@]}" commit -q -m "Night queue: summary"
push_main || echo "warning: could not push summary"
[[ "$stopped" == infra ]] && exit 1
exit 0
