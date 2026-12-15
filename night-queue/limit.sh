#!/usr/bin/env bash
# Usage-limit detection for night-queue/run.sh. Sourced by run.sh.

# limit_kind <result.json> <stderr file>: prints "weekly", "limit", or nothing.
# Claude reports a limit as a normal "success" result with a short message, so the
# subtype is ignored. Long results are real work output and are not scanned.
limit_kind() {
  local json="$1" err="$2" text
  text="$(jq -r 'select(.result != null and (.result | length) < 500) | .result' "$json" 2>/dev/null)
$(tail -c 2000 "$err" 2>/dev/null)"
  if grep -qiE 'weekly (usage )?limit' <<< "$text"; then echo weekly; return; fi
  if grep -qiE 'usage limit|hit your .*limit|rate limit|limit reached|quota|resets' <<< "$text"; then echo limit; return; fi
  # No cost and at most one turn with a limit-like message (Claude only; Cursor has no such fields).
  if jq -e '(.total_cost_usd // -1) == 0 and (.num_turns // 99) <= 1 and ((.result // "") | test("limit"; "i"))' "$json" > /dev/null 2>&1; then
    echo limit
  fi
}
