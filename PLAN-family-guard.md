# Child logins cannot remove family members (plan)

## 1. Goal / non-goals
**Goal:** Only a parent login may remove another login from a family. A child login can never remove anyone (decision: "children cannot remove anyone", so child->parent and child->child are both blocked), enforced in the `remove_family_member` RPC and hidden in the /family UI. Reason: a child could remove the only parent, be promoted to parent and then see its siblings' profiles. Gilad decided to block it (Dec 13, 19:50).
**Non-goals:** a roles hierarchy among parents, changing RLS visibility, changing `leave_family`, `detach_member` or `delete_my_account`.

## 2. Acceptance criteria
1. [ ] `remove_family_member(p_user)` raises `42501` ('only a parent can remove a login') when the caller's role is not 'parent'; nothing changes in that case (child->parent, child->child, child->self).
2. [ ] Parent->any login of its own family still works; a target outside the family is still `P0002`; the only login still gets `22023 'only member'`; a child can still call `leave_family()` and it works as before.
3. [ ] Migration `supabase/migrations/NNNN_family_remove_parent_only.sql` (next free number after origin/main) is `create or replace` of `remove_family_member` only, idempotent, privileges re-stated (revoke from public, anon; grant to authenticated).
4. [ ] `canRemoveMember(me, target, members)` in `src/lib/domain.ts` is false unless `me.role === 'parent'`; the /family screen shows no "הסרה" for a child viewer. "יציאה מהמשפחה" stays for a child.
5. [ ] Tests: RLS test (child cannot remove the parent or a sibling child, nothing moves; child can leave; parent can remove), unit tests for `canRemoveMember`, the existing e2e "d" test updated (child sees 0 "הסרה" buttons). The old RLS test "a child may remove the parent and is promoted" is replaced by the new rule.
6. [ ] AGENTS.md line about leaving a family, the comment above `canRemoveMember` and the stale "any member" wording are updated.
7. [ ] `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run test:rls`, `npm run build:web` pass.

## 3. Files
supabase/migrations/NNNN_family_remove_parent_only.sql (new); src/lib/domain.ts; src/app/family.tsx (only if needed); tests/unit/familyLeave.test.ts; tests/rls/rls.test.mjs; tests/e2e/family.spec.mjs; AGENTS.md. Nothing else.

## 4. Verify
Commands above. RLS tests run against the LIVE project, so the new test is red until the migration is applied; the bot applies it right before merge. Do NOT apply the migration yourself.

## 5. Risks
Old UI build on live (before deploy) still shows the button to a child; the RPC then errors and the UI shows "ההסרה נכשלה". Acceptable for the minutes between migration and Pages deploy.
