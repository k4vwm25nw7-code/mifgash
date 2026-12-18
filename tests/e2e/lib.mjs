// Shared E2E helpers: throwaway users, the run's state file and browser sessions.
// Every user is registered in the state file before anything else is done with
// it, so teardown can delete it even if setup fails halfway.
import { randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

import { adminClient, signInAs, SUPABASE_URL } from '../../scripts/lib/supabase-admin.mjs';

import { DEVICE, ORIGIN } from './device.ts';

export { adminClient };

const STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
export const AVATAR_PATH = (id) => `${id}/avatar.jpg`;
// Lane prefixes stay out of the hourly cron. This suite still deletes its own
// leftovers, including e2e260, e2e370, e2e410, e2e700, e2e730, e2e760, e2e910, e2e999, pro270, pro275 and adm310.
const E2E_EMAIL = /^test-(e2e999|e2e990|e2e910|e2e760|e2e730|e2e700|e2e410|e2e370|e2e260|e2e210|e2e070|e2e|student|tutor|admin|sms015|pro270|pro275|w640|adm310|gcal680)-[0-9a-f-]+@example\.com$/;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Retries on the auth rate limit (429) with exponential backoff.
export async function withBackoff(fn, tries = 10) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (error?.status !== 429 || attempt >= tries - 1) throw error;
      await sleep(Math.min(30_000, 1000 * 2 ** attempt));
    }
  }
}

export function readState(file = process.env.E2E_STATE_FILE) {
  if (!file) throw new Error('E2E_STATE_FILE is not set (run through playwright test)');
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function writeState(file, state) {
  writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
}

// Creates a confirmed throwaway user (no email is sent) and records its id.
// `kind` is the email prefix after `test-` (default `e2e`). `e2e070`, `e2e210`,
// `e2e410` and `sms015` stay out of the shared cleanup regex so a parallel suite
// does not delete those users.
export async function createUser(admin, state, file, kind = process.env.E2E_USER_KIND || 'e2e') {
  const email = `test-${kind}-${randomUUID()}@example.com`;
  const { data, error } = await withBackoff(async () => {
    const result = await admin.auth.admin.createUser({ email, email_confirm: true });
    if (result.error?.status === 429) throw result.error;
    return result;
  });
  if (error) throw error;
  state.userIds.push(data.user.id);
  writeState(file, state);
  return { id: data.user.id, email };
}

// A session for the browser: generateLink returns the token, verifyOtp
// exchanges it; no email is sent.
export async function sessionFor(admin, email) {
  const { session } = await withBackoff(() => signInAs(admin, email));
  return session;
}

// signInAs with the same 429 backoff, for specs that also need the signed-in client.
export function signInAsWithBackoff(admin, email) {
  return withBackoff(() => signInAs(admin, email));
}

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

// The insert trigger copies is_test from the login email. Prefixes outside that
// pattern (e2e070, e2e210) stay public once approved. Mark them hidden before approval.
// A localhost Origin still sees the row, which is how these specs read it.
export async function hideFromPublicSearch(admin, tutorId) {
  assertOk(await admin.from('tutors').update({ is_test: true }).eq('id', tutorId), 'hide test tutor');
}

// A prefix outside is_throwaway_test_email is listable and queues an admin mail
// on insert. Hide it and seal that notice before approval.
export async function shieldTestTutor(admin, tutorId) {
  await hideFromPublicSearch(admin, tutorId);
  await readAndSealOutbox(admin, 'admin_tutor_notice_emails', { tutor_id: tutorId });
}

// Deletes everything the users own, then the users. Demo tutors are never
// touched (is_demo filter, and only ids this suite created are passed).
export async function deleteUsers(admin, ids) {
  if (ids.length === 0) return;
  const failures = [];
  const step = async (what, fn) => {
    try {
      assertOk(await fn(), what);
    } catch (e) {
      failures.push(e.message);
    }
  };
  const list = ids.join(',');
  await step('bookings', () => admin.from('bookings').delete().or(`booked_by.in.(${list}),tutor_id.in.(${list})`));
  await step('reviews', () => admin.from('reviews').delete().or(`student_id.in.(${list}),tutor_id.in.(${list})`));
  await step('availability_rules', () => admin.from('availability_rules').delete().in('tutor_id', ids));
  await step('time_off', () => admin.from('time_off').delete().in('tutor_id', ids));
  await step('lesson_types', () => admin.from('lesson_types').delete().in('tutor_id', ids));
  await step('tutor_private', () => admin.from('tutor_private').delete().in('tutor_id', ids));
  await step('tutors', () => admin.from('tutors').delete().in('id', ids).eq('is_demo', false));
  await step('avatars', () => admin.storage.from('avatars').remove(ids.map(AVATAR_PATH)));
  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error && error.status !== 404) failures.push(`user ${id}: ${error.message}`);
  }
  if (failures.length) throw new Error(`E2E cleanup failed:\n${failures.join('\n')}`);
}

// Users left behind by a run that was killed before its teardown.
export async function staleUserIds(admin, olderThanMs) {
  const cutoff = Date.now() - olderThanMs;
  const ids = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) {
      if (u.email && E2E_EMAIL.test(u.email) && Date.parse(u.created_at) < cutoff) ids.push(u.id);
    }
    if (data.users.length < 1000) return ids;
  }
}

// Matches PostgREST reads of one table.
export const restTable = (table) => (url) => url.pathname === `/rest/v1/${table}`;

// Fails every request to the table until page.unrouteAll(); supabase-js
// retries failed GETs, so a single abort would go unnoticed.
export async function failRequests(page, table) {
  await page.route(restTable(table), (route) => route.abort());
}

// A browser context signed in as the user (the session goes into the
// Supabase storage key of the local origin only).
export async function signedInContext(browser, session, device = DEVICE) {
  return browser.newContext({
    ...device,
    storageState: {
      cookies: [],
      origins: [{ origin: ORIGIN, localStorage: [{ name: STORAGE_KEY, value: JSON.stringify(session) }] }],
    },
  });
}

const PERIOD_HEADER = /^(בוקר|צהריים|ערב) · (\d+ מועדים|מועד אחד)$/;
const SLOT_TIME = /^\d{1,2}:\d{2}$/;

// Picks the first free slot; expands a collapsed period group in SlotPicker when needed.
export async function clickFirstSlotButton(scope) {
  const slots = scope.getByRole('button', { name: SLOT_TIME });
  if ((await slots.count()) > 0 && (await slots.first().isVisible())) {
    await slots.first().click();
    return;
  }
  const headers = scope.getByRole('button', { name: PERIOD_HEADER });
  for (let i = 0, n = await headers.count(); i < n; i++) {
    const header = headers.nth(i);
    if ((await header.getAttribute('aria-expanded')) === 'false') await header.click();
  }
  await slots.first().click();
}

// Reads outbox rows, then claims and marks them sent so send-tutor-notices
// will not deliver them (the claim filter is claimed_at is null). Filters must
// name this run's rows only.
export async function readAndSealOutbox(admin, table, filters) {
  let read = admin.from(table).select('*');
  for (const [key, value] of Object.entries(filters)) read = read.eq(key, value);
  const { data, error } = await read;
  if (error) throw new Error(`${table}: ${error.message}`);
  const rows = data ?? [];
  let seal = admin.from(table).update({
    claimed_at: new Date().toISOString(),
    sent_at: new Date().toISOString(),
  });
  for (const [key, value] of Object.entries(filters)) seal = seal.eq(key, value);
  const sealed = await seal;
  if (sealed.error) throw new Error(`seal ${table}: ${sealed.error.message}`);
  return rows;
}
