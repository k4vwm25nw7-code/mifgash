// Tests the DEPLOYED `contact` Edge Function (migration 0027 applied, function
// deployed with --no-verify-jwt, secrets set). Needs the service role key file
// (row checks and cleanup). Sends 5 real "[בדיקה]" mails; every row this run
// created is deleted in after(), which also resets the hourly rate limit.
// Do not run at the same time as tests/e2e/contact.spec.mjs (same IP, same limit).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';

import { SUPABASE_ANON_KEY } from '../../scripts/lib/supabase-admin.mjs';
import { adminClient, cleanup, makeUser } from '../helpers.mjs';

const REF = process.env.SUPABASE_PROJECT_REF ?? 'splafkvueovbfavyllfd';
const FUNCTION_URL = `https://${REF}.supabase.co/functions/v1/contact`;
const TEST_PREFIX = '[בדיקה]';
const admin = adminClient();
const run = randomUUID().slice(0, 8);
const runStart = new Date().toISOString();

const valid = (n) => ({
  category: 'שאלה',
  message: `${TEST_PREFIX} ${run} הודעה ${n}`,
  replyEmail: '',
  website: '',
  elapsedMs: 5000,
});

function send(body, { method = 'POST', headers = {}, token = SUPABASE_ANON_KEY, raw } = {}) {
  return fetch(FUNCTION_URL, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: method === 'GET' ? undefined : (raw ?? JSON.stringify(body)),
  });
}

async function expectError(res, status, code) {
  assert.equal(res.status, status);
  const body = await res.json();
  if (code) assert.deepEqual(body, { error: code });
  else assert.equal(typeof body.error, 'string');
}

async function rowsOfRun() {
  const { data, error } = await admin
    .from('contact_messages')
    .select('message, user_id, reply_email')
    .like('message', `${TEST_PREFIX} ${run}%`);
  assert.ifError(error);
  return data;
}

async function deleteTestRows(since) {
  const { error } = await admin
    .from('contact_messages')
    .delete()
    .like('message', `${TEST_PREFIX}%`)
    .gte('created_at', since);
  assert.ifError(error);
}

before(async () => {
  // Rows left by an aborted run from this machine would count toward the limit.
  await deleteTestRows(new Date(Date.now() - 3600 * 1000).toISOString());
});

after(async () => {
  try {
    await deleteTestRows(runStart);
    assert.deepEqual(await rowsOfRun(), []);
  } finally {
    await cleanup();
  }
});

describe('contact function: rejected requests', () => {
  it('405 for GET, 415 for text/plain, 413 over 8 KB', async () => {
    await expectError(await send(null, { method: 'GET' }), 405);
    await expectError(await send(null, { headers: { 'Content-Type': 'text/plain' }, raw: 'hello' }), 415);
    await expectError(await send({ ...valid('big'), message: 'א'.repeat(5000) }), 413);
  });

  it('403 for a foreign Origin; CORS preflight from either Pages origin is 204', async () => {
    await expectError(await send(valid('origin'), { headers: { Origin: 'https://evil.example' } }), 403, 'forbidden');
    for (const origin of ['https://comen-il.pages.dev', 'https://mifgash-il.pages.dev']) {
      const pre = await fetch(FUNCTION_URL, { method: 'OPTIONS', headers: { Origin: origin } });
      assert.equal(pre.status, 204, origin);
      assert.equal(pre.headers.get('access-control-allow-origin'), origin);
    }
  });

  it('400 with the validation code for a short message and a bad email', async () => {
    await expectError(await send({ ...valid('short'), message: 'קצר' }), 400, 'message_short');
    await expectError(await send({ ...valid('email'), replyEmail: 'a@b.co\r\nBcc: x@y.co' }), 400, 'email');
  });

  it('too fast: 400 too_fast and nothing saved', async () => {
    await expectError(await send({ ...valid('fast'), elapsedMs: 500 }), 400, 'too_fast');
    assert.deepEqual(await rowsOfRun(), []);
  });

  it('honeypot: 200 ok and nothing saved', async () => {
    const res = await send({ ...valid('bot'), website: 'https://spam.example' });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, delivered: true });
    assert.deepEqual(await rowsOfRun(), []);
  });
});

describe('contact function: valid messages and the rate limit', () => {
  it('five messages are saved (a user token sets user_id), the sixth gets 429', async () => {
    const student = await makeUser('student');
    for (let n = 1; n <= 4; n++) {
      const res = await send(valid(n));
      assert.equal(res.status, 200, `message ${n}`);
      // delivered is false when the mail failed; the row is saved either way.
      assert.equal((await res.json()).ok, true);
    }
    const signedIn = await send({ ...valid(5), replyEmail: 'test-reply@example.com' }, { token: student.session.access_token });
    assert.equal(signedIn.status, 200);

    const rows = await rowsOfRun();
    assert.equal(rows.length, 5);
    const five = rows.find((r) => r.message.endsWith('הודעה 5'));
    assert.equal(five.user_id, student.id);
    assert.equal(five.reply_email, 'test-reply@example.com');
    assert.ok(rows.filter((r) => r !== five).every((r) => r.user_id === null && r.reply_email === null));

    // A forged X-Forwarded-For must not give the sender a fresh quota.
    await expectError(await send(valid(6), { headers: { 'X-Forwarded-For': '203.0.113.77' } }), 429, 'rate_limited');
    assert.equal((await rowsOfRun()).length, 5);
  });
});
