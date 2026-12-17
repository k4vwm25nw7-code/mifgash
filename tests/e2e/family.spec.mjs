// Family accounts: a parent invites a child login, a student invites its own
// parent, a child sees only its own lessons, and the tutor sees for whom and
// through whom a lesson was booked. Uses its own throwaway users and tutor.
import { expect, test } from '@playwright/test';

import { addDays, jerusalemDay, zonedToUtc } from '../../src/lib/domain.ts';

import { adminClient, createUser, readState, sessionFor, signedInContext , signInAsWithBackoff } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

const ALL_WEEK = Array.from({ length: 7 }, (_, weekday) => ({ weekday, start_min: 6 * 60, end_min: 24 * 60 }));
const DAY = addDays(jerusalemDay(new Date()), 3);
const slot = (hour) => zonedToUtc(DAY, hour * 60).toISOString();

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

let admin;
let tutor, parent, child, kid, kidParent, secondParent;
let lessonTypeId;
const contexts = [];

async function contextFor(browser, user) {
  const context = await signedInContext(browser, await sessionFor(admin, user.email));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  contexts.push(context);
  return context;
}

async function memberOf(userId) {
  const { data, error } = await admin.from('family_members').select('*').eq('user_id', userId).single();
  if (error) throw new Error(`family_members: ${error.message}`);
  return data;
}

async function profilesOf(familyId) {
  const { data, error } = await admin.from('student_profiles').select('id, name').eq('family_id', familyId);
  if (error) throw new Error(`student_profiles: ${error.message}`);
  return data;
}

async function book(client, startsAt, note, studentId) {
  const result = await client
    .rpc('book_slot', { p_lesson_type: lessonTypeId, p_starts_at: startsAt, p_note: note, p_student: studentId ?? null })
    .single();
  assertOk(result, 'book_slot');
  return result.data.booking_id;
}

// Creates the invite in the UI and returns the link shown under it.
async function inviteLink(page, button) {
  await page.getByRole('button', { name: button }).click();
  const link = page.getByLabel('קישור ההזמנה');
  await expect(link).toHaveText(/\/join\?token=/);
  await expect(page.getByText(/הקישור (הועתק|שותף)/)).toBeVisible();
  return link.innerText();
}

async function accept(page, url, name) {
  await page.goto(url);
  await page.getByLabel('השם שלך').fill(name);
  await page.getByRole('button', { name: 'הצטרפות למשפחה' }).click();
  await expect(page).toHaveURL(/\/family$/);
}

test.beforeAll(async () => {
  const state = readState();
  admin = adminClient();
  const file = process.env.E2E_STATE_FILE;
  tutor = await createUser(admin, state, file);
  parent = await createUser(admin, state, file);
  child = await createUser(admin, state, file);
  kid = await createUser(admin, state, file);
  kidParent = await createUser(admin, state, file);
  secondParent = await createUser(admin, state, file);

  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: `מורה משפחות ${state.run}`,
      bio: 'פרופיל אוטומטי של בדיקות קצה.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e-tutor-contact@example.com',
      min_notice_hours: 1,
      cancel_window_hours: 0,
      auto_confirm: false,
    }),
    'tutor',
  );
  assertOk(
    await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e-family' }),
    'tutor_private',
  );
  const lt = await admin
    .from('lesson_types')
    .insert({ tutor_id: tutor.id, name: 'שיעור משפחה', minutes: 60, price_ils: 100 })
    .select('id')
    .single();
  assertOk(lt, 'lesson type');
  lessonTypeId = lt.data.id;
  assertOk(await admin.from('availability_rules').insert(ALL_WEEK.map((r) => ({ tutor_id: tutor.id, ...r }))), 'rules');
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');
});

test.afterAll(async () => {
  for (const context of contexts) await context.close();
});

test('a. a parent adds נועה, invites a child login, and the child joins', async ({ browser }) => {
  const parentPage = await (await contextFor(browser, parent)).newPage();
  await parentPage.goto('family');
  await parentPage.getByLabel('שם', { exact: true }).fill('אמא בדיקה');
  const saveName = parentPage.getByRole('button', { name: 'שמירת השם' });
  await saveName.click();
  // Disabled again once the saved name is loaded back.
  await expect(saveName).toBeDisabled();
  await parentPage.getByRole('link', { name: 'הוספת בני משפחה' }).click();
  await parentPage.getByLabel('הוספת תלמיד').fill('נועה');
  await parentPage.getByRole('button', { name: 'הוספה' }).click();
  await expect(parentPage.getByLabel('שם התלמיד')).toHaveCount(2);

  await parentPage.getByRole('button', { name: 'הזמנת ילד' }).click();
  await parentPage.getByRole('radio', { name: 'נועה' }).click();
  const url = await inviteLink(parentPage, 'יצירת קישור לילד');
  if (await parentPage.getByText('הקישור הועתק').isVisible()) {
    expect(await parentPage.evaluate(() => navigator.clipboard.readText())).toBe(url);
  }

  const childPage = await (await contextFor(browser, child)).newPage();
  await accept(childPage, url, 'נועה');
  await expect(childPage.getByText('תלמיד: נועה')).toBeVisible();
  await expect(childPage.getByLabel('הוספת תלמיד')).toHaveCount(0);
  await expect(childPage.getByRole('button', { name: 'הזמנת ילד' })).toHaveCount(0);
});

test('c. a child sees only its own lessons, without a switcher; the tutor sees for whom and through whom', async ({ browser }) => {
  const { family_id: familyId } = await memberOf(parent.id);
  const profiles = await profilesOf(familyId);
  const noa = profiles.find((p) => p.name === 'נועה');
  const sibling = profiles.find((p) => p.name !== 'נועה');
  const { client } = await signInAsWithBackoff(admin, parent.email);
  await book(client, slot(9), 'שיעור של נועה', noa.id);
  await book(client, slot(11), 'שיעור של האח', sibling.id);

  const childPage = await (await contextFor(browser, child)).newPage();
  await childPage.goto('my-bookings');
  await expect(childPage.getByText('שיעור של נועה')).toBeVisible();
  await expect(childPage.getByText('שיעור של האח')).toHaveCount(0);
  await expect(childPage.getByRole('group', { name: 'השיעורים של' })).toHaveCount(0);

  const parentPage = await (await contextFor(browser, parent)).newPage();
  await parentPage.goto('my-bookings');
  const switcher = parentPage.getByRole('radiogroup', { name: 'השיעורים של', exact: true });
  await expect(switcher).toBeVisible();
  await switcher.getByRole('radio', { name: 'נועה' }).click();
  await expect(parentPage.getByText('שיעור של נועה')).toBeVisible();
  await expect(parentPage.getByText('שיעור של האח')).toHaveCount(0);

  const tutorPage = await (await contextFor(browser, tutor)).newPage();
  await tutorPage.goto('dashboard');
  await expect(tutorPage.getByText('שיעור עם נועה · דרך אמא בדיקה')).toBeVisible();
});

test('b. a student with a lesson invites its parent as the student; the parent sees the lesson', async ({ browser }) => {
  const { client: kidClient } = await signInAsWithBackoff(admin, kid.email);
  const kidMember = await memberOf(kid.id);
  const [kidProfile] = await profilesOf(kidMember.family_id);
  assertOk(await kidClient.from('student_profiles').update({ name: 'קובי' }).eq('id', kidProfile.id), 'rename kid');
  await book(kidClient, slot(13), 'השיעור של קובי');
  // The parent has a lesson of its own, so the family ends with two profiles.
  const { client: parentClient } = await signInAsWithBackoff(admin, kidParent.email);
  const [ownProfile] = await profilesOf((await memberOf(kidParent.id)).family_id);
  assertOk(await parentClient.from('student_profiles').update({ name: 'רוני' }).eq('id', ownProfile.id), 'rename own');
  await book(parentClient, slot(15), 'השיעור של רוני');

  const kidPage = await (await contextFor(browser, kid)).newPage();
  await kidPage.goto('family');
  await kidPage.getByRole('link', { name: 'הוספת בני משפחה' }).click();
  const url = await inviteLink(kidPage, 'הזמנת ההורים שלי');

  const parentPage = await (await contextFor(browser, kidParent)).newPage();
  await accept(parentPage, url, 'הורה של קובי');
  const after = await memberOf(kid.id);
  expect({ role: after.role, student_profile_id: after.student_profile_id }).toEqual({
    role: 'child',
    student_profile_id: kidProfile.id,
  });

  await parentPage.goto('my-bookings');
  const switcher = parentPage.getByRole('radiogroup', { name: 'השיעורים של', exact: true });
  await expect(switcher).toBeVisible();
  await switcher.getByRole('radio', { name: 'קובי' }).click();
  await expect(parentPage.getByText('השיעור של קובי')).toBeVisible();
});

test('d. a child leaves and takes נועה and her lesson along', async ({ browser }) => {
  const { family_id: oldFamily, student_profile_id: noaId } = await memberOf(child.id);
  const childPage = await (await contextFor(browser, child)).newPage();
  await childPage.goto('family');
  await expect(childPage.getByRole('button', { name: 'יציאה מהמשפחה' })).toBeVisible();
  await expect(childPage.getByRole('button', { name: 'הסרה' })).toHaveCount(0);
  childPage.once('dialog', (dialog) => dialog.accept());
  await childPage.getByRole('button', { name: 'יציאה מהמשפחה' }).click();
  await expect(childPage.getByRole('heading', { name: 'השיעור בשבילי' })).toBeVisible();
  await expect(childPage.getByText('אפשר למחוק את החשבון')).toHaveCount(0);
  await expect(childPage.getByRole('button', { name: 'יציאה מהמשפחה' })).toHaveCount(0);

  const after = await memberOf(child.id);
  expect(after.family_id).not.toBe(oldFamily);
  expect({ role: after.role, student_profile_id: after.student_profile_id }).toEqual({
    role: 'parent',
    student_profile_id: null,
  });
  expect(await profilesOf(after.family_id)).toEqual([{ id: noaId, name: 'נועה' }]);
  expect((await profilesOf(oldFamily)).some((p) => p.id === noaId)).toBe(false);

  await childPage.goto('my-bookings');
  await expect(childPage.getByText('שיעור של נועה')).toBeVisible();
  const parentPage = await (await contextFor(browser, parent)).newPage();
  await parentPage.goto('my-bookings');
  await expect(parentPage.getByText('שיעור של האח')).toBeVisible();
  await expect(parentPage.getByText('שיעור של נועה')).toHaveCount(0);
});

test('e. a parent removes another parent, who lands in a family of its own', async ({ browser }) => {
  const { family_id: familyId } = await memberOf(kidParent.id);
  const { client } = await signInAsWithBackoff(admin, kidParent.email);
  const invite = await client.rpc('create_family_invite', { p_kind: 'parent' });
  assertOk(invite, 'create_family_invite');
  const { client: secondClient } = await signInAsWithBackoff(admin, secondParent.email);
  assertOk(
    await secondClient.rpc('accept_family_invite', { p_token: invite.data, p_name: 'הורה שני' }),
    'accept_family_invite',
  );

  const page = await (await contextFor(browser, kidParent)).newPage();
  await page.goto('family');
  const row = page
    .locator('div')
    .filter({ hasText: 'הורה שני', has: page.getByRole('button', { name: 'הסרה' }) })
    .last();
  page.once('dialog', (dialog) => dialog.accept());
  await row.getByRole('button', { name: 'הסרה' }).click();
  await expect(page.getByText('הורה שני')).toHaveCount(0);

  const removed = await memberOf(secondParent.id);
  expect(removed.family_id).not.toBe(familyId);
  expect(removed.role).toBe('parent');
  const fresh = await profilesOf(removed.family_id);
  expect(fresh.map((p) => p.name)).toEqual(['ללא שם']);
  expect((await memberOf(kid.id)).family_id).toBe(familyId);
});
