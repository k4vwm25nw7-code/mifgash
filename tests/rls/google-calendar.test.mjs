// Google Calendar tokens are service-role only. Skips until the migration is
// applied. Users are test-gcal680-* so a parallel cleanup does not delete them,
// and this file deletes them itself. Never touches the protected tutor.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import { adminClient, anonClient } from '../helpers.mjs';
import { signInAs } from '../../scripts/lib/supabase-admin.mjs';

const PROTECTED_TUTOR_ID = '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa';
const REF = process.env.SUPABASE_PROJECT_REF ?? 'splafkvueovbfavyllfd';
const admin = adminClient();
const anon = anonClient();
const created = [];

async function managementQuery(query) {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  assert.ok(token, 'SUPABASE_ACCESS_TOKEN must be set');
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  assert.equal(res.status, 201, `management query failed with HTTP ${res.status}`);
  return res.json();
}

async function makeLogin(role) {
  const email = `test-gcal680-${randomUUID()}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  created.push(data.user.id);
  assert.notEqual(data.user.id, PROTECTED_TUTOR_ID);
  if (role === 'tutor') {
    const { client } = await signInAs(admin, email);
    const { error: tutorError } = await client.from('tutors').insert({
      id: data.user.id,
      display_name: 'בדיקת יומן',
      bio: 'נוצר אוטומטית',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: `gcal680-${data.user.id}@example.com`,
    });
    if (tutorError) throw tutorError;
    await admin
      .from('admin_tutor_notice_emails')
      .update({ claimed_at: new Date().toISOString(), sent_at: new Date().toISOString() })
      .eq('tutor_id', data.user.id);
    return { id: data.user.id, email, client };
  }
  const { client } = await signInAs(admin, email);
  return { id: data.user.id, email, client };
}

let ready = false;

before(async () => {
  const rows = await managementQuery("select to_regclass('public.tutor_google_calendar_tokens') as name");
  ready = rows[0]?.name != null;
});

after(async () => {
  const failures = [];
  for (const id of created) {
    assert.notEqual(id, PROTECTED_TUTOR_ID);
    await admin.storage.from('avatars').remove([`${id}/avatar.jpg`]);
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error && error.status !== 404) failures.push(`${id}: ${error.message}`);
  }
  if (failures.length) throw new Error(failures.join('\n'));
});

describe('google calendar tokens', () => {
  it('hides tokens and the event id from clients and shows the tutor only their email', async (t) => {
    if (!ready) {
      t.skip('google calendar migration is not applied');
      return;
    }
    const tutor = await makeLogin('tutor');
    const student = await makeLogin('student');
    assert.notEqual(tutor.id, PROTECTED_TUTOR_ID);

    const privileges = await managementQuery(`
      select
        has_table_privilege('anon', 'public.tutor_google_calendar_tokens', 'SELECT') as anon_select,
        has_table_privilege('authenticated', 'public.tutor_google_calendar_tokens', 'SELECT') as auth_select,
        has_table_privilege('authenticated', 'public.tutor_google_calendar_tokens', 'INSERT') as auth_insert,
        has_table_privilege('anon', 'public.tutor_google_oauth_states', 'SELECT') as anon_state,
        has_column_privilege('authenticated', 'public.bookings', 'google_calendar_event_id', 'SELECT') as event_select,
        has_column_privilege('authenticated', 'public.bookings', 'google_calendar_event_id', 'UPDATE') as event_update,
        has_function_privilege('anon', 'public.my_google_calendar_status()', 'EXECUTE') as anon_fn,
        has_function_privilege('authenticated', 'public.my_google_calendar_status()', 'EXECUTE') as auth_fn
    `);
    assert.equal(privileges[0].anon_select, false);
    assert.equal(privileges[0].auth_select, false);
    assert.equal(privileges[0].auth_insert, false);
    assert.equal(privileges[0].anon_state, false);
    assert.equal(privileges[0].event_select, false);
    assert.equal(privileges[0].event_update, false);
    assert.equal(privileges[0].anon_fn, false);
    assert.equal(privileges[0].auth_fn, true);

    const hidden = await tutor.client.from('tutor_google_calendar_tokens').select('refresh_token');
    assert.ok(hidden.error, 'tutor must not read tokens');
    const inserted = await tutor.client.from('tutor_google_calendar_tokens').insert({
      tutor_id: tutor.id,
      refresh_token: 'should-not-insert',
    });
    assert.ok(inserted.error, 'tutor must not write tokens');
    const anonRead = await anon.from('tutor_google_calendar_tokens').select('tutor_id');
    assert.ok(anonRead.error, 'anon must not read tokens');
    const anonFn = await anon.rpc('my_google_calendar_status');
    assert.ok(anonFn.error, 'anon must not call the status RPC');

    const empty = await tutor.client.rpc('my_google_calendar_status').maybeSingle();
    assert.ifError(empty.error);
    assert.equal(empty.data.connected, false);
    assert.equal(empty.data.google_email, null);

    const { error: saveError } = await admin.from('tutor_google_calendar_tokens').insert({
      tutor_id: tutor.id,
      refresh_token: 'refresh-token-test-value',
      access_token: 'access-token-test-value',
      google_email: 'pro-gcal680@example.com',
    });
    assert.ifError(saveError);

    const mine = await tutor.client.rpc('my_google_calendar_status').maybeSingle();
    assert.ifError(mine.error);
    assert.equal(mine.data.connected, true);
    assert.equal(mine.data.google_email, 'pro-gcal680@example.com');
    assert.equal(JSON.stringify(mine.data).includes('refresh-token'), false);
    assert.equal(JSON.stringify(mine.data).includes('access-token'), false);

    const theirs = await student.client.rpc('my_google_calendar_status').maybeSingle();
    assert.ifError(theirs.error);
    assert.equal(theirs.data, null);

    const eventRead = await tutor.client.from('bookings').select('google_calendar_event_id').limit(1);
    assert.ok(eventRead.error, 'event id is not granted');
  });
});
