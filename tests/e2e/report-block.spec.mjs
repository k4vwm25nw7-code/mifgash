// Report and block from a tutor profile: the report is queued for the admin
// mail and can be closed, and a block hides that pro from the reporter.
// Outbox rows are claimed immediately so the notice sender does not mail anyone.
import { expect, test } from '@playwright/test';

import {
  adminClient,
  createUser,
  hideFromPublicSearch,
  readAndSealOutbox,
  readState,
  sessionFor,
  signedInContext,
} from './lib.mjs';

test.describe.configure({ mode: 'serial', timeout: 120_000 });

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

let admin;
let state;
let student;
let tutor;
let tutorName;
let reportId;

test.beforeAll(async () => {
  state = readState();
  admin = adminClient();
  const file = process.env.E2E_STATE_FILE;
  const run = `${state.run}-070`;
  tutorName = `מורה דיווח ${run}`;
  student = await createUser(admin, state, file, 'e2e070');
  tutor = await createUser(admin, state, file, 'e2e070');
  student.session = await sessionFor(admin, student.email);
  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: tutorName,
      bio: 'פרופיל אוטומטי של בדיקת דיווח.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e070-report@example.com',
      min_notice_hours: 1,
      cancel_window_hours: 0,
      horizon_days: 7,
    }),
    'tutor',
  );
  // The insert queues an admin notice because this email is not the shared
  // throwaway pattern. Claim it before anything else can send it.
  const notice = await readAndSealOutbox(admin, 'admin_tutor_notice_emails', { tutor_id: tutor.id });
  expect(notice).toHaveLength(1);
  expect(notice[0].sent_at).toBeNull();
  await hideFromPublicSearch(admin, tutor.id);
  assertOk(await admin.from('tutor_private').insert({ tutor_id: tutor.id }), 'private');
  assertOk(
    await admin.from('lesson_types').insert({ tutor_id: tutor.id, name: 'שיעור דיווח', minutes: 60, price_ils: 90 }),
    'lesson type',
  );
  assertOk(
    await admin.from('availability_rules').insert(ALL_WEEK.map((row) => ({ tutor_id: tutor.id, ...row }))),
    'hours',
  );
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');
});

test.afterAll(async () => {
  if (!tutor) return;
  // Drop the profile from public search even if user deletion is still running.
  await admin.from('tutors').update({ is_test: true }).eq('id', tutor.id);
});

test('signed-out report opens the sign-in page', async ({ page }) => {
  await page.goto(`tutor?id=${tutor.id}`);
  await expect(page.getByRole('heading', { name: tutorName })).toBeVisible();
  await page.getByRole('button', { name: 'דיווח', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?/);
});

test('a student reports the profile and an admin closes the report', async ({ browser }) => {
  const details = `פירוט בדיקה 070 ${state.run}`;
  const studentContext = await signedInContext(browser, student.session);
  try {
    const page = await studentContext.newPage();
    await page.goto(`tutor?id=${tutor.id}`);
    await expect(page.getByRole('heading', { name: tutorName })).toBeVisible();
    await page.getByRole('button', { name: 'דיווח', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'דיווח על פרופיל' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('radio', { name: 'ספאם', exact: true }).click();
    await sheet.getByLabel('פירוט').fill(details);
    await sheet.getByRole('button', { name: 'שליחת הדיווח' }).click();
    await expect(sheet.getByText('הדיווח נשלח. נטפל בו בהקדם.')).toBeVisible();
  } finally {
    await studentContext.close();
  }

  const stored = await admin
    .from('content_reports')
    .select('id, reason, details, status')
    .eq('reporter_id', student.id)
    .eq('target_id', tutor.id)
    .single();
  assertOk(stored, 'report row');
  expect(stored.data).toMatchObject({ reason: 'spam', details, status: 'open' });
  reportId = stored.data.id;
  const queued = await readAndSealOutbox(admin, 'content_report_emails', { report_id: reportId });
  expect(queued).toEqual([
    expect.objectContaining({ report_id: reportId, channel: 'email', sent_at: null, attempts: 0 }),
  ]);

  const adminContext = await signedInContext(browser, readState().users.admin.session);
  try {
    const page = await adminContext.newPage();
    await page.goto('admin');
    const entry = page.locator('div').filter({ hasText: details }).filter({ has: page.getByRole('button', { name: 'סימון כטופל' }) }).last();
    await expect(entry).toBeVisible();
    await expect(entry.getByText('פרופיל · ספאם')).toBeVisible();
    await entry.getByRole('button', { name: 'סימון כטופל' }).click();
    await expect(page.getByText(details)).toHaveCount(0);
  } finally {
    await adminContext.close();
  }
  const closed = await admin.from('content_reports').select('status, handled_by').eq('id', reportId).single();
  assertOk(closed, 'handled');
  expect(closed.data.status).toBe('handled');
  expect(closed.data.handled_by).toBe(readState().users.admin.id);
});

test('blocking hides the pro from search and the profile, and unblocking restores them', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    await page.goto('');
    const card = page.locator(`a[href*="tutor?id=${tutor.id}"]`);
    await expect(card).toHaveCount(1);

    await page.goto(`tutor?id=${tutor.id}`);
    await page.getByRole('button', { name: 'חסימה', exact: true }).click();
    await expect(page.getByText('המשתמש חסום', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'ביטול חסימה' })).toBeVisible();

    await page.goto('');
    await expect(page.locator('a[href*="tutor?id="]').first()).toBeVisible();
    await expect(card).toHaveCount(0);

    await page.goto('profile');
    await expect(page.getByText(tutorName, { exact: false })).toBeVisible();
    await expect(page.getByText('חסימות', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'ביטול חסימה' }).click();
    await expect(page.getByText('חסימות', { exact: true })).toHaveCount(0);

    await page.goto(`tutor?id=${tutor.id}`);
    await expect(page.getByRole('heading', { name: tutorName })).toBeVisible();
    await page.goto('');
    await expect(card).toHaveCount(1);
  } finally {
    await context.close();
  }
  const blocks = await admin.from('user_blocks').select('blocked_id').eq('blocker_id', student.id);
  assertOk(blocks, 'blocks');
  expect(blocks.data).toEqual([]);
});

test('a failed block check hides contact on the profile and the list in search', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const failRelation = (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    await page.route('**/rest/v1/rpc/block_relation*', failRelation);
    await page.goto(`tutor?id=${tutor.id}`);
    await expect(page.getByRole('heading', { name: tutorName })).toBeVisible();
    await expect(page.getByText('לא הצלחנו לטעון את פרטי הקשר וההזמנה.')).toBeVisible();
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
    await page.unroute('**/rest/v1/rpc/block_relation*', failRelation);
    await page.getByRole('button', { name: 'נסו שוב' }).click();
    await expect(page.locator('a[href^="mailto:"]')).toHaveCount(1);

    const failBlocks = (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    await page.route('**/rest/v1/user_blocks*', failBlocks);
    await page.goto('');
    await expect(page.getByText('לא הצלחנו לטעון את רשימת בעלי המקצוע')).toBeVisible();
    await expect(page.locator(`a[href*="tutor?id=${tutor.id}"]`)).toHaveCount(0);
    await page.unroute('**/rest/v1/user_blocks*', failBlocks);
    await page.getByRole('button', { name: 'נסו שוב' }).click();
    await expect(page.locator(`a[href*="tutor?id=${tutor.id}"]`)).toHaveCount(1);
  } finally {
    await context.close();
  }
});

test('the blocks section is hidden for a student without blocks and shown to a pro', async ({ browser }) => {
  const studentContext = await signedInContext(browser, student.session);
  try {
    const page = await studentContext.newPage();
    await page.goto('profile');
    await expect(page.getByText('התנתקות')).toBeVisible();
    await expect(page.getByText('חסימות', { exact: true })).toHaveCount(0);
  } finally {
    await studentContext.close();
  }
  assertOk(await admin.from('profiles').update({ role: 'tutor' }).eq('id', tutor.id), 'tutor role');
  tutor.session = await sessionFor(admin, tutor.email);
  const tutorContext = await signedInContext(browser, tutor.session);
  try {
    const page = await tutorContext.newPage();
    await page.goto('profile');
    await expect(page.getByText('חסימות', { exact: true })).toBeVisible();
    await expect(page.getByText('אין משתמשים חסומים.')).toBeVisible();
  } finally {
    await tutorContext.close();
  }
});
