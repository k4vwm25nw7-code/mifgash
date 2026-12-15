# Night queue

Briefs for Claude Code that run unattended in GitHub Actions (.github/workflows/night-queue.yml): every night at 21:00 UTC (23:00 Israel time in winter), or on demand with `gh workflow run night-queue.yml`.

- pending/NAME.md: one brief per file, processed in name order. Format: common rules, then "Task: ...". No secrets or personal emails in briefs.
- done/NAME.md: the brief with its result appended once it ran.
- last-summary.md: summary of the latest run, for the morning check.
- A brief whose branch night/NAME already has a PR is skipped. On a usage limit the runner waits 30 minutes and retries; if time runs out the remaining briefs stay in pending/.
- Repo secrets: CLAUDE_CODE_OAUTH_TOKEN, SUPABASE_ACCESS_TOKEN, SUPABASE_SERVICE_ROLE_KEY, and optionally NIGHT_QUEUE_GH_TOKEN (a token that may create PRs; without it the workflow token is used).
<!-- pr smoke -->
