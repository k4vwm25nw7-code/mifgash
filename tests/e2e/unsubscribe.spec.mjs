// Tutor-alert unsubscribe: GET only redirects; the app confirm page POSTs to disable.
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../../scripts/lib/supabase-admin.mjs';

import { adminClient, createUser, deleteUsers, readState, sessionFor } from './lib.mjs';

const FN = `${SUPABASE_URL}/functions/v1/unsubscribe-tutor-alert`;
const APP_UNSUB = 'https://k4vwm25nw7-code.github.io/mifgash/unsubscribe';

test.describe.configure({ mode: 'serial' });

let admin;
let stateFile;
let student;
let alertId;
let unsubscribeToken;

test.beforeAll(async () => {
  admin = adminClient();
  stateFile = process.env.E2E_STATE_FILE;
  student = await createUser(admin, readState(), stateFile);
  // The insert trigger needs auth.uid(), so the alert is created as the student.
  const session = await sessionFor(admin, student.email);
  const asStudent = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
    global: { headers: { Authorization: 'Bearer ' + session.access_token } },
  });
  const created = await asStudent.from('tutor_alerts').insert({ subjects: ['מתמטיקה'] });
  if (created.error) throw created.error;
  const { data, error } = await admin
    .from('tutor_alerts')
    .select('id, unsubscribe_token')
    .eq('user_id', student.id)
    .single();
  if (error) throw error;
  alertId = data.id;
  unsubscribeToken = data.unsubscribe_token;
});

test.afterAll(async () => {
  await admin.from('tutor_alerts').delete().eq('id', alertId);
  await deleteUsers(admin, [student.id]);
});

async function alertActive() {
  const { data, error } = await admin.from('tutor_alerts').select('active').eq('id', alertId).single();
  if (error) throw error;
  return data.active;
}

test('GET on the function does not deactivate and redirects to the app', async () => {
  expect(await alertActive()).toBe(true);
  const res = await fetch(`${FN}?token=${encodeURIComponent(unsubscribeToken)}`, { redirect: 'manual' });
  expect(res.status).toBe(302);
  const location = res.headers.get('location');
  expect(location).toBe(`${APP_UNSUB}?token=${encodeURIComponent(unsubscribeToken)}`);
  expect(await alertActive()).toBe(true);
});

test('confirm page POST deactivates the alert', async ({ page }) => {
  expect(await alertActive()).toBe(true);
  await page.goto(`unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`);
  await expect(page.getByRole('button', { name: 'ביטול ההתראה', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'ביטול ההתראה', exact: true }).click();
  await expect(page.getByText('ההתראה בוטלה. לא יישלחו עוד מיילים עבור התראה זו.')).toBeVisible();
  expect(await alertActive()).toBe(false);
});