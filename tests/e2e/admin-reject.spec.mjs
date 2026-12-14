// Rejecting a pending tutor asks first: cancelling the sheet keeps the tutor
// pending, confirming marks it rejected. The tutor is a throwaway user of this
// file, registered in the state file so teardown deletes it.
import { expect, test } from '@playwright/test';

import { adminClient, createUser, readState, signedInContext } from './lib.mjs';

test.describe.configure({ mode: 'serial' });

let tutorId;

async function tutorStatus(id) {
  const { data, error } = await adminClient().from('tutors').select('status').eq('id', id).single();
  if (error) throw new Error(error.message);
  return data.status;
}

test.beforeAll(async () => {
  const state = readState();
  const admin = adminClient();
  const tutor = await createUser(admin, state, process.env.E2E_STATE_FILE);
  tutorId = tutor.id;
  const { error } = await admin.from('tutors').insert({
    id: tutor.id,
    display_name: `מורה לדחייה ${state.run}`,
    bio: 'פרופיל אוטומטי של בדיקות קצה.',
    subjects: ['מתמטיקה'],
    levels: ['בגרויות'],
    regions: ['מרכז'],
    online: true,
    in_person: false,
    email: 'e2e-tutor-contact@example.com',
  });
  if (error) throw new Error(`tutor: ${error.message}`);
});

// The pending card of this file's tutor and its reject button.
async function openRejectSheet(page) {
  await page.goto('admin');
  const card = page.locator(`a[href*="tutor?id=${tutorId}"]`).first();
  await expect(card).toBeVisible();
  const entry = page
    .locator('div')
    .filter({ has: card })
    .filter({ has: page.getByRole('button', { name: 'דחייה', exact: true }) })
    .last();
  await entry.getByRole('button', { name: 'דחייה', exact: true }).click();
  await expect(page.getByText('לדחות את הפרופיל?', { exact: true })).toBeVisible();
  await expect(page.getByText(`הפרופיל של מורה לדחייה ${readState().run} יסומן כלא מאושר.`)).toBeVisible();
  return card;
}

test('cancelling the reject sheet keeps the tutor pending', async ({ browser }) => {
  const { admin } = readState().users;
  const context = await signedInContext(browser, admin.session);
  try {
    const page = await context.newPage();
    const card = await openRejectSheet(page);
    await page.getByRole('button', { name: 'ביטול', exact: true }).click();
    await expect(page.getByText('לדחות את הפרופיל?', { exact: true })).toHaveCount(0);
    await expect(card).toBeVisible();
    expect(await tutorStatus(tutorId)).toBe('pending');
  } finally {
    await context.close();
  }
});

test('confirming the reject sheet marks the tutor rejected', async ({ browser }) => {
  const { admin } = readState().users;
  const context = await signedInContext(browser, admin.session);
  try {
    const page = await context.newPage();
    const card = await openRejectSheet(page);
    await page.getByRole('button', { name: 'דחיית הפרופיל', exact: true }).click();
    // Since #132 a rejected tutor stays listed under "מורים שלא אושרו" with "אישור מחדש".
    await expect(card).toHaveCount(1);
    const listedEntry = card.locator('xpath=ancestor::div[.//*[@role="button" and @aria-label="אישור מחדש"]][1]');
    await expect(listedEntry.getByRole('button', { name: 'אישור מחדש', exact: true })).toHaveCount(1);
    await expect.poll(() => tutorStatus(tutorId)).toBe('rejected');
  } finally {
    await context.close();
  }
});
