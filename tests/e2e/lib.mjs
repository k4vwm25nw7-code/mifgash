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
const E2E_EMAIL = /^test-(e2e|student|tutor|admin|sms015)-[0-9a-f-]+@example\.com$/;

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
// `kind` is the email prefix after `test-` (default `e2e`). The SMS sign-in
// spec uses `sms015` so a parallel suite's cleanup does not delete its users.
export async function createUser(admin, state, file, kind = 'e2e') {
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
