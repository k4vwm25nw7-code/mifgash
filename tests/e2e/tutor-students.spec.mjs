// A tutor keeps a regular student: adds the student and a weekly lesson, sees
// it in the week view, cancels one lesson, moves the next, adds a note and
// checks the student card. The throwaway tutor is deleted by global teardown.
import { expect, test } from '@playwright/test';

import { addDays, jerusalemDay, weekdayOf, WEEKDAYS } from '../../src/lib/domain.ts';

import { adminClient, createUser, readState, sessionFor, signedInContext } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));
function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

let state;
let admin;
let tutor;
let context;
let studentName;

test.beforeAll(async ({ browser }) => {
  state = readState();
  admin = adminClient();
  const file = process.env.E2E_STATE_FILE;
  const run = `${state.run}-TS`;
  studentName = `תלמיד קבוע ${run}`;

  tutor = await createUser(admin, state, file);
  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: `מורה תלמידים קבועים ${run}`,
      bio: 'פרופיל אוטומטי של בדיקת תלמידים קבועים.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e-tutor-contact@example.com',
      min_notice_hours: 0,
      horizon_days: 30,
    }),
    'tutor row',
  );
  assertOk(
    await admin.from('lesson_types').insert({ tutor_id: tutor.id, name: 'שיעור בדיקה', minutes: 60, price_ils: 100 }),
    'lesson type',
  );
  assertOk(
    await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: tutor.id, ...r }))),
    'availability',
  );
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');
  context = await signedInContext(browser, await sessionFor(admin, tutor.email));
});

test.afterAll(async () => {
  await context?.close();
});

test('regular student: weekly lesson in the calendar, cancel one, move one, note, card', async () => {
  const page = await context.newPage();
  const today = jerusalemDay(new Date());
  const first = addDays(today, 1);
  const weekday = weekdayOf(first);

  await page.goto('dashboard');
  await page.getByRole('link', { name: /התלמידים שלי/ }).click();
  await page.getByRole('button', { name: 'הוספה לרשימת התלמידים' }).click();
  await page.getByLabel('שם', { exact: true }).fill(studentName);
  await page.getByLabel('טלפון (לא חובה)').fill('050-1234567');
  await page.getByRole('button', { name: 'שמירה' }).click();
  await page.getByRole('link', { name: new RegExp(studentName) }).click();

  await expect(page.getByText('050-1234567')).toBeVisible();
  await page.getByRole('button', { name: 'הוספת שיעור קבוע' }).click();
  await page.getByRole('checkbox', { name: WEEKDAYS[weekday], exact: true }).click();
  await page.getByLabel('שעת התחלה').fill('17:00');
  await page.getByRole('button', { name: 'שמירה' }).click();
  await expect(page.getByText('השיעור הקבוע נוסף')).toBeVisible();

  // Week view: the lesson is an outlined block; tapping it opens the day.
  await page.goto('dashboard');
  if (weekday === 0) await page.getByRole('button', { name: 'הבא' }).click();
  await page.getByRole('button', { name: `17:00 ${studentName}` }).click();
  await expect(page.getByText(studentName)).toBeVisible();
  await page.getByRole('button', { name: 'ביטול הפעם' }).click();
  await expect(page.getByText('השיעור בוטל הפעם')).toBeVisible();
  await expect(page.getByRole('button', { name: 'החזרת השיעור' })).toBeVisible();

  // The next week's lesson moves to 18:30 and gets a note.
  await page.getByRole('radio', { name: 'שבוע' }).click();
  await page.getByRole('button', { name: 'הבא' }).click();
  await page.getByRole('button', { name: `17:00 ${studentName}` }).click();
  await page.getByRole('button', { name: 'העברה' }).click();
  await page.getByLabel('שעת התחלה').fill('18:30');
  await page.getByRole('button', { name: 'העברה למועד הזה' }).click();
  await expect(page.getByText(/השיעור הועבר/)).toBeVisible();
  await page.getByRole('button', { name: 'הערה', exact: true }).click();
  await page.getByRole('textbox', { name: 'הערה', exact: true }).fill('שברים ועשרוניים');
  await page.getByRole('button', { name: 'שמירה' }).click();
  await expect(page.getByText('ההערה נשמרה')).toBeVisible();

  // The card lists both lessons with their state and the note.
  const { data: student, error } = await admin
    .from('tutor_students')
    .select('id')
    .eq('tutor_id', tutor.id)
    .single();
  if (error) throw error;
  await page.goto(`tutor-student?id=${student.id}`);
  await expect(page.getByText('בוטל', { exact: true })).toBeVisible();
  await expect(page.getByText('הועבר', { exact: true })).toBeVisible();
  await expect(page.getByText('שברים ועשרוניים')).toBeVisible();
  await expect(page.getByText(/18:30/).first()).toBeVisible();

  await page.evaluate(() => {
    window.__shared = null;
    navigator.share = async (data) => {
      window.__shared = data;
    };
  });
  await page.getByRole('button', { name: 'שליחת קישור' }).click();
  await expect(page.getByText('הקישור שותף')).toBeVisible();
  const shared = await page.evaluate(() => window.__shared);
  expect(shared.title).toBe('הדף שלי במפגש');
  expect(shared.text).toBe('שלום! אפשר לראות את הדף שלי ולקבוע מפגש');
  expect(shared.url).toContain('/t?id=');
  expect(shared.url).not.toContain(tutor.id);

  // The sheet can fail; the same button then copies the line and the short link.
  await page.evaluate(() => {
    window.__copied = null;
    navigator.share = async () => {
      throw new Error('unsupported');
    };
    navigator.clipboard.writeText = async (text) => {
      window.__copied = text;
    };
  });
  await page.getByRole('button', { name: 'שליחת קישור' }).click();
  await expect(page.getByText('הקישור הועתק')).toBeVisible();
  await expect(page.getByText('הקישור שותף')).toHaveCount(0);
  const copied = await page.evaluate(() => window.__copied);
  expect(copied).toBe(`שלום! אפשר לראות את הדף שלי ולקבוע מפגש\n${shared.url}`);

  await page.evaluate(() => {
    navigator.share = async () => {
      throw new Error('unsupported');
    };
    navigator.clipboard.writeText = async () => {
      throw new Error('denied');
    };
  });
  await page.getByRole('button', { name: 'שליחת קישור' }).click();
  await expect(page.getByText('השליחה נכשלה. נסו שוב.')).toBeVisible();
  await expect(page.getByText('הקישור הועתק')).toHaveCount(0);
});

test('tutor marks a past regular lesson', async () => {
  const { data: student, error } = await admin
    .from('tutor_students')
    .select('id')
    .eq('tutor_id', tutor.id)
    .eq('name', studentName)
    .single();
  if (error) throw error;
  const day = addDays(jerusalemDay(new Date()), -7);
  assertOk(
    await admin.from('tutor_lesson_series').insert({
      tutor_id: tutor.id,
      tutor_student_id: student.id,
      weekday: weekdayOf(day),
      start_min: 8 * 60,
      minutes: 60,
      first_day: day,
      last_day: day,
    }),
    'past series',
  );

  const page = await context.newPage();
  await page.goto(`tutor-student?id=${student.id}`);
  const group = page.getByRole('group', { name: 'סימון השיעור' });
  await expect(group).toHaveCount(1);
  await expect(group.getByRole('checkbox', { name: 'לא סומן' })).toBeChecked();
  await group.getByRole('checkbox', { name: 'שולם ב-PayBox' }).click();
  await expect(group.getByRole('checkbox', { name: 'שולם ב-PayBox' })).toBeChecked();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'שולם ב-PayBox' })).toBeChecked();
  await page.getByRole('checkbox', { name: 'לא הגיע' }).click();
  await expect(page.getByRole('checkbox', { name: 'לא הגיע' })).toBeChecked();
  await page.getByRole('checkbox', { name: 'לא סומן' }).click();
  await expect(page.getByRole('checkbox', { name: 'לא סומן' })).toBeChecked();
});
