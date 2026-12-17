// A service price change must show on the next search load and on pull-to-refresh.
// The search tab stays mounted, so this used to keep the previous "החל מ-" price.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, deleteUsers, readState, sessionFor, signedInContext } from './lib.mjs';

const tab = (page, name) => page.getByRole('tablist', { name: 'ניווט ראשי' }).getByRole('tab', { name, exact: true });

function assertOk({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`);
}

function cardOf(page, tutorId) {
  return page.locator(`a[href*="tutor?id=${tutorId}"]`).locator('xpath=..');
}

async function makePricedTutor(admin, state, file, displayName) {
  const tutor = await createUser(admin, state, file);
  assertOk(
    await admin.from('tutors').insert({
      id: tutor.id,
      display_name: displayName,
      bio: 'פרופיל אוטומטי לבדיקת מחיר בחיפוש.',
      subjects: ['מתמטיקה'],
      levels: ['בגרויות'],
      regions: ['מרכז'],
      online: true,
      in_person: false,
      email: 'e2e-price@example.com',
    }),
    'tutor row',
  );
  assertOk(
    await admin.from('tutor_private').insert({ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/e2e-price' }),
    'tutor private',
  );
  assertOk(
    await admin.from('lesson_types').insert([
      { tutor_id: tutor.id, name: 'שיעור זול', minutes: 45, price_ils: 20 },
      { tutor_id: tutor.id, name: 'שיעור יקר', minutes: 60, price_ils: 100 },
    ]),
    'lesson types',
  );
  assertOk(
    await admin.from('availability_rules').insert({ tutor_id: tutor.id, weekday: 6, start_min: 1320, end_min: 1380 }),
    'weekly hours',
  );
  assertOk(await admin.from('tutors').update({ status: 'approved' }).eq('id', tutor.id), 'approve');
  return tutor;
}

// Lowest paid price becomes 100 once the ₪20 service is free.
async function dropCheapService(admin, tutorId) {
  const types = await admin.from('lesson_types').select('id, price_ils').eq('tutor_id', tutorId);
  assertOk(types, 'lesson types');
  const cheap = types.data.find((t) => t.price_ils === 20);
  assertOk(await admin.from('lesson_types').update({ price_ils: 0 }).eq('id', cheap.id), 'update price');
  const row = await admin.from('tutors').select('price_ils').eq('id', tutorId).single();
  assertOk(row, 'price');
  expect(row.data.price_ils).toBe(100);
}

// Downward pull on the hero, while the list is still at the top.
async function pullDown(page) {
  const hero = page.getByTestId('home-hero');
  const box = await hero.boundingBox();
  if (!box) throw new Error('search hero has no box');
  // The bar band, above the search pill, so the drag does not open the filter sheet.
  const x = box.x + box.width / 2;
  const y = box.y + 30;
  await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    if (!el) throw new Error('no element');
    const fire = (type, cy) => {
      const touch = new Touch({ identifier: 1, target: el, clientX: x, clientY: cy, pageX: x, pageY: cy });
      el.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          cancelable: true,
          touches: type === 'touchend' ? [] : [touch],
          changedTouches: [touch],
        }),
      );
    };
    fire('touchstart', y);
    fire('touchmove', y + 96);
    fire('touchend', y + 96);
  }, { x, y });
}

test.describe.configure({ mode: 'serial' });

let admin;
let stateFile;
let student;
let focusTutor;
let pullTutor;

test.beforeAll(async () => {
  admin = adminClient();
  stateFile = process.env.E2E_STATE_FILE;
  const state = readState();
  student = await createUser(admin, state, stateFile);
  student.session = await sessionFor(admin, student.email);
  focusTutor = await makePricedTutor(admin, state, stateFile, 'בדיקת מחיר');
  pullTutor = await makePricedTutor(admin, state, stateFile, 'בדיקת רענון');
});

test.afterAll(async () => {
  await deleteUsers(admin, [student.id, focusTutor.id, pullTutor.id]);
});

test('opening search again shows the updated starting price', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const role = page.waitForResponse((r) => r.url().includes('/rest/v1/profiles'));
    await page.goto('');
    await role;
    const card = cardOf(page, focusTutor.id);
    await expect(card).toContainText('₪20');

    await dropCheapService(admin, focusTutor.id);

    await tab(page, 'מועדפים').click();
    await expect(page).toHaveURL(/\/favorites$/);
    await tab(page, 'חיפוש').click();
    await expect(card).toContainText('₪100');
    await expect(card).not.toContainText('₪20');
  } finally {
    await context.close();
  }
});

test('pull to refresh shows the updated starting price', async ({ browser }) => {
  const context = await signedInContext(browser, student.session);
  try {
    const page = await context.newPage();
    const role = page.waitForResponse((r) => r.url().includes('/rest/v1/profiles'));
    await page.goto('');
    await role;
    const card = cardOf(page, pullTutor.id);
    await expect(card).toContainText('₪20');

    await dropCheapService(admin, pullTutor.id);
    await pullDown(page);
    await expect(card).toContainText('₪100');
    await expect(card).not.toContainText('₪20');
  } finally {
    await context.close();
  }
});
