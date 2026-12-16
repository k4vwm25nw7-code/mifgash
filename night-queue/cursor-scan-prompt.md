You are an independent, READ-ONLY bug reviewer for the Mifgash app (Expo / React Native + Supabase; live web https://mifgash-il.pages.dev). Read AGENTS.md and STORE.md first. Do NOT modify, commit, or push any code or files; only produce the report text on stdout.

Goal: a full end-to-end bug scan before submission to the App Store and Google Play in the next few days. Cover:
- Every user flow: visitor/student/parent (search, filters, tutor profile, contact/booking/lesson requests, favorites, family features, login, profile, reviews), pro/tutor (become-pro wizard, approval status, dashboard, availability, services/prices, lessons, packages/punch cards, share, notifications/alerts, settings), admin (approvals, moderation, cancels, admin pages).
- Auth and email flows: sign-in codes and magic links, redirects, new-tutor registration must actually send the admin approval email, approval/rejection emails, lesson/booking notices, reminders, unsubscribe links, contact form; edge functions in supabase/functions and their DB triggers/outbox.
- Security: RLS for anon/authenticated/admin, SECURITY DEFINER functions, exposed personal data, edge function auth, secrets in the client bundle.
- Crashes and error handling, empty/loading/error states, network failures, deep links, 404.
- RTL/Hebrew and copy rules: no slash gender forms, profession-neutral pro copy, never require a payment method, privacy/terms pages name no vendors.
- iOS/Android specifics: safe areas, keyboard, Android back button, permissions, app.json/eas.json config.
- Store review blockers: in-app account deletion (Apple 5.1.1(v) and Google Play account deletion incl. web URL), privacy policy link in-app and public URL, terms, demo/review account, permission usage strings, support contact, Sign in with Apple if third-party login exists, payments/IAP, user-generated content moderation/report/block.
- The scheduled "Live smoke" workflow fails: it reports "non-demo approved tutor visible to anon: 502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa", but the project rule says live search must show the 13 demo tutors plus that profile. Say whether the script or the data is wrong. Also the failure-report step errors with "github.rest.issues.createIssue is not a function".

Only report real issues you can back with evidence; no style nits, no speculative features. Output ONLY a Markdown report in English:
# Bug scan 2026-12-16 (Cursor)
## Summary (counts by severity, top blockers)
## Findings, prioritized P0 (store blocker / data loss / security), P1 (broken flow), P2 (functional bug), P3 (minor). Each: title, severity, area, evidence or reproduction, root cause with file:line, suggested fix.
## Store readiness checklist (table: requirement, OK / missing / unknown, evidence)
