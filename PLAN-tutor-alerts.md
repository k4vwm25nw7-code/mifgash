## 1. Goal and non-goals

**Goal:** Email students when a newly **approved** tutor matches their saved search filters (same semantics as browse: OR within subjects/levels, AND across dimensions; locality via `coverage_locality_ids` / online / mode; optional day via `tutors_available_on`; price cap).

**Non-goals:** Push alerts; alerting on profile edits (only `pending → approved`); retrying failed emails; exposing owner email or unsubscribe token in the client; new npm deps; changing search header layout (alert CTA lives under filter chips or in `FilterSheet` footer).

**Data choices:** **Per login** (`user_id`): email goes to the login address, not a student profile. **Typed columns** on `tutor_alerts` (mirror `tutorQueryFilters` + optional `filter_day date`, check constraints on subjects/levels/mode/domain) — matchable in SQL without drift. **Unsubscribe:** `unsubscribe_token_hash` on the alert; **`unsubscribe_token` column revoked from `anon`/`authenticated`** (service role reads it when sending mail only — simplest persistent raw secret).

**Sender:** Extend **`send-tutor-notices`** (same cron, `x-cron-secret`, SMTP, `deliverable`, `NOTICE_EMAIL_ENABLED`) to claim a second outbox `tutor_alert_emails` after cancel notices.

---

## 2. Acceptance criteria

1. Search: with `hasActiveFilters(query)`, show **"התראה על מורים חדשים"** (under chips or sheet); signed-out → `SignInPrompt` / `/login?next=`; success/limit (5)/error Hebrew copy with slash forms.
2. Profile: **"ההתראות שלי"** lists alerts (`alertSummary` Hebrew), delete, empty state.
3. Migration `0030_tutor_alerts.sql`: `tutor_alerts` (RLS owner CRUD, cap 5 trigger, `active`), `tutor_alert_emails` (service-only, PK `(alert_id, tutor_id, channel)`, claim/sent); `tutor_alert_matches` / `tutor_alerts_enqueue_for_tutor`; trigger on `tutors` when `status` becomes `approved`; skip `is_demo`, emails matching `^test-(e2e|student|tutor|admin)-…@example\.com$`, and `alert.user_id = tutor.id`.
4. Edge: extended `send-tutor-notices` sends RTL HTML + text; unsubscribe GET function `--no-verify-jwt` disables one alert by token.
5. Tests + screenshots per requirements; definition-of-done commands pass.

---

## 3. Files to create/change

| Area | Files |
|------|--------|
| DB | `supabase/migrations/0030_tutor_alerts.sql` |
| Edge | `supabase/functions/send-tutor-notices/index.ts`, `notices.ts` (add `buildNewTutorAlertEmail` + escape helpers) |
| Edge | `supabase/functions/unsubscribe-tutor-alert/index.ts`, `unsubscribe.ts` (copy pattern from `contact/`) |
| Pure TS | `src/lib/tutorAlerts.ts` — `browseQueryToAlertPayload`, `alertSummary`, shared escape if needed |
| Client | `src/lib/api.ts` — list/create/delete alerts |
| UI | `src/app/(tabs)/index.tsx`, `src/components/FilterSheet.tsx` (CTA), `src/app/(tabs)/profile.tsx` |
| Tests | `tests/unit/tutorAlerts.test.ts`, extend `notices.test.ts` |
| RLS | `tests/rls/rls.test.mjs` — RLS, cap, matcher, enqueue, trigger catalog |
| E2E | `tests/e2e/tutor-alerts.spec.mjs` |
| Screens | `scripts/screenshots.mjs` + fixtures |

---

## 4. Tests

- **Unit:** payload from `BrowseQuery`, `alertSummary`, email HTML/text, escaping.
- **test:rls:** owner-only / anon hidden / 5th insert fails; `tutor_alert_matches` (locality+mode, price, subjects, levels, domain, day); enqueue dedupe; demo/test/self skip; unsubscribe edge via HTTP or service check.
- **Trigger without public test tutor:** Prefer **`managementQuery` `begin; … rollback;`**: set `request.jwt.claims` to admin `sub`, `admin_set_tutor_status(…,'approved')`, assert outbox, **`rollback`** — tutor never commits as approved. Complement: **`admin.rpc('tutor_alerts_enqueue_for_tutor')`** on **pending** tutors for matcher/outbox without approval; `pg_trigger` row proves wiring.
- **E2E:** filter → save alert → profile list → delete; cleanup user in `afterAll`.

---

## 5. Verification commands

`npx tsc --noEmit && npx expo lint && npm test && npm run test:rls` (after `npm run db:apply`); deploy functions; `npm run test:e2e` (alerts spec); `node scripts/screenshots.mjs …`; full AGENTS.md definition-of-done.

---

## 6. Risks / open questions

- **Day filter:** Treat like search — require `tutor.id = any(tutors_available_on(filter_day))` at enqueue time (may miss tutors who open calendar later; acceptable unless product wants “ignore day”).
- **Duplicate alerts:** Same filters allowed unless coordinator wants unique constraint on normalized columns.
- **Coordinator:** Apply migration, deploy `send-tutor-notices` + `unsubscribe-tutor-alert`, no new cron job.


---
## Coordinator amendments (binding, override the above)
- NO day filter in alerts (drop filter_day; a date saved now would expire). Alerts store subjects, levels, domain, locality/mode, price cap only (whatever of tutorQueryFilters except day/sort/text search).
- Unsubscribe: a single random raw token column (uuid/random hex, default generated) with select/update revoked from anon/authenticated; no separate hash column. The unsubscribe function looks it up with the service role, sets active=false, returns a small Hebrew RTL HTML page; invalid token => same neutral page.
- The migration must NOT be applied to live before merge. Therefore add scripts/tutor-alerts-check.sql: a rollback-only SQL check (header explains, same style as scripts/cancel-notices-check.sql) that, inside one transaction ending in ROLLBACK, includes or assumes the 0030 migration and asserts: owner-only RLS (set local role authenticated + request.jwt.claims), anon has no access, 6th alert fails, matcher cases (subject OR, level OR, domain, price cap, online/in-person/locality incl. radius edge cases), approval trigger queues exactly one outbox row per matching active alert, re-approval (approved->pending->approved) does not duplicate, demo and test-pattern tutors and self never queue, inactive alerts never queue. It must raise an exception on any failed assertion. Coordinator runs it as: cat migration + check in one transaction via the Management API. Also add the matching RLS cases to tests/rls/rls.test.mjs (they will run after merge). 
- Keep test-tutor detection identical to the existing cleanup test-user regex (reuse it).
- Email link base: https://k4vwm25nw7-code.github.io/mifgash/ ; unsubscribe URL https://splafkvueovbfavyllfd.supabase.co/functions/v1/unsubscribe-tutor-alert?token=...
- Skip e2e spec if time is short; unit + SQL check + screenshots are mandatory. Screenshot fixtures: add the alert CTA and profile list to scripts/screenshots.mjs fixture routes OR a separate small script; and write the rendered email HTML to a file via a tiny node script so the coordinator can screenshot it.

