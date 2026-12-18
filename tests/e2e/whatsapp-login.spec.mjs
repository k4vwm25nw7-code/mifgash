// Phone is the only sign-in. Every /auth/v1/otp, /verify and PUT /user call is
// answered locally: no code is ever sent. A successful verify returns a real
// session of a throwaway user (prefix test-p290-).
import { expect, test } from '@playwright/test';

import { adminClient, createUser, readState, sessionFor, signedInContext } from './lib.mjs';

const authPath = (path) => (url) => url.pathname === `/auth/v1/${path}`;

function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    // Like GoTrue: the API version header (so supabase-js reads `code`) is exposed to the page.
    headers: {
      'access-control-allow-origin': '*',
      'access-control-expose-headers': 'x-supabase-api-version',
      'x-supabase-api-version': '2024-01-01',
    },
    body: JSON.stringify(body),
  });
}

test('w1. SMS code: invalid number, wrong code, then signs in and returns to next', async ({ page }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'p290');
  const session = await sessionFor(admin, user.email);

  const sent = [];
  await page.route(authPath('otp'), (route) => {
    sent.push(route.request().postDataJSON());
    return json(route, 200, {});
  });
  const verified = [];
  await page.route(authPath('verify'), (route) => {
    const body = route.request().postDataJSON();
    verified.push(body);
    if (body.token !== '222222') return json(route, 403, { code: 'otp_expired', msg: 'Token has expired or is invalid' });
    return json(route, 200, session);
  });

  await page.goto('login?next=/my-bookings');
  await expect(page.getByRole('heading', { name: 'כניסה עם מספר טלפון נייד' })).toBeVisible();
  await expect(page.getByText('נשלח קוד התחברות ב-SMS לנייד. אין צורך בסיסמה.')).toHaveCount(0);

  await page.getByLabel('נייד').fill('123');
  await page.getByRole('button', { name: 'שליחת קוד התחברות' }).click();
  await expect(page.getByText('יש להזין מספר נייד ישראלי, למשל 050-1234567')).toBeVisible();
  expect(sent).toHaveLength(0);

  await page.getByLabel('נייד').fill('050-1234567');
  await page.getByRole('button', { name: 'שליחת קוד התחברות' }).click();
  const code = page.getByLabel('קוד');
  await expect(code).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0].phone).toBe('+972501234567');
  expect(sent[0].channel).toBe('sms');
  await expect(page.getByRole('heading', { name: 'קוד ב-SMS' })).toBeVisible();
  await expect(page.getByRole('button', { name: /שליחה חוזרת בעוד \d+ שניות/ })).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: 'קבלת עדכונים בווטסאפ' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'יש לי חשבון ישן עם מייל' })).toHaveCount(0);

  await code.fill('12');
  await page.getByRole('button', { name: 'התחברות', exact: true }).click();
  await expect(page.getByText('יש להזין את 6 הספרות מה-SMS')).toBeVisible();

  await code.fill('111111');
  await page.getByRole('button', { name: 'התחברות', exact: true }).click();
  await expect(page.getByText('הקוד שגוי או שפג תוקפו. אפשר לבקש קוד חדש.')).toBeVisible();

  await code.fill('222222');
  await page.getByRole('button', { name: 'התחברות', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'איך קוראים לך?' })).toBeVisible();
  await page.getByLabel('שם', { exact: true }).fill('נועה בדיקה');
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page).toHaveURL(/\/my-bookings$/);
  expect(verified.at(-1)).toMatchObject({ phone: '+972501234567', token: '222222', type: 'sms' });
});

test('w2. a rate-limited send names the limit; there is no email sign-in', async ({ page }) => {
  await page.route(authPath('otp'), (route) => json(route, 429, { code: 'over_sms_send_rate_limit', msg: 'rate limit' }));

  await page.goto('login');
  await page.getByLabel('נייד').fill('0521234567');
  await page.getByRole('button', { name: 'שליחת קוד התחברות' }).click();
  await expect(page.getByText('יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.')).toBeVisible();
  await expect(page.getByLabel('מייל')).toHaveCount(0);
  await expect(page.getByText('יש לי חשבון ישן עם מייל')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'קבלת עדכונים בווטסאפ' })).toHaveCount(0);
});

test('w3. an email login adds a phone; a number on another login is refused', async ({ browser }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'p290');
  const session = await sessionFor(admin, user.email);
  const context = await signedInContext(browser, session);
  const page = await context.newPage();

  const updates = [];
  await page.route(authPath('user'), (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    const body = route.request().postDataJSON();
    updates.push(body);
    if (body.phone === '+972501111111') return json(route, 422, { code: 'phone_exists', msg: 'phone exists' });
    return json(route, 200, { ...session.user, phone_change: body.phone.slice(1) });
  });
  const confirmedAt = new Date().toISOString();
  await page.route(authPath('verify'), (route) =>
    json(route, 200, {
      ...session,
      user: { ...session.user, phone: '972502222222', phone_confirmed_at: confirmedAt },
    }),
  );

  await page.goto('profile');
  await expect(page.getByText(user.email)).toBeVisible();
  const section = page.getByRole('heading', { name: 'הוספת מספר טלפון' });
  await expect(section).toBeVisible();
  await expect(page.getByRole('button', { name: 'הוספת מייל' })).toHaveCount(0);

  await page.getByLabel('נייד').fill('050-1111111');
  await page.getByRole('button', { name: 'שליחת קוד', exact: true }).click();
  await expect(page.getByText('המספר כבר שייך לחשבון אחר. אפשר להתחבר איתו ישירות.')).toBeVisible();

  await page.getByLabel('נייד').fill('050-2222222');
  await page.getByRole('button', { name: 'שליחת קוד', exact: true }).click();
  await page.getByLabel('קוד').fill('333333');
  await page.getByRole('button', { name: 'אימות', exact: true }).click();
  await expect(section).toHaveCount(0);
  expect(updates.map((u) => [u.phone, u.channel])).toEqual([
    ['+972501111111', 'sms'],
    ['+972502222222', 'sms'],
  ]);
  await context.close();
});

test('w4. a phone-only login adds an email by code', async ({ browser }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'p290');
  const real = await sessionFor(admin, user.email);
  // The stored session looks like a phone sign-in: a confirmed phone, no email.
  const phoneOnly = {
    ...real,
    user: { ...real.user, email: '', phone: '972503333333', phone_confirmed_at: new Date().toISOString() },
  };
  const context = await signedInContext(browser, phoneOnly);
  const page = await context.newPage();

  const updates = [];
  await page.route(authPath('user'), (route) => {
    if (route.request().method() !== 'PUT') return route.fallback();
    updates.push(route.request().postDataJSON());
    return json(route, 200, phoneOnly.user);
  });
  const verified = [];
  await page.route(authPath('verify'), (route) => {
    verified.push(route.request().postDataJSON());
    return json(route, 200, { ...phoneOnly, user: { ...phoneOnly.user, email: 'new-address@example.com' } });
  });

  await page.goto('profile');
  await expect(page.getByText('050-3333333')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'הוספת מספר טלפון' })).toHaveCount(0);
  const section = page.getByRole('button', { name: 'הוספת מייל' });
  await expect(section).toBeVisible();
  // The closed row is named "הוספת מייל". A substring label would match that button.
  await expect(page.getByLabel('מייל', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'שליחת קוד', exact: true })).toHaveCount(0);
  await section.click();
  await section.click();
  await expect(page.getByLabel('מייל', { exact: true })).toHaveCount(0);
  await section.click();

  await page.getByLabel('מייל', { exact: true }).fill('not-an-email');
  await page.getByRole('button', { name: 'שליחת קוד', exact: true }).click();
  await expect(page.getByText('יש להזין כתובת מייל תקינה')).toBeVisible();
  expect(updates).toHaveLength(0);

  await page.getByLabel('מייל', { exact: true }).fill('new-address@example.com');
  await page.getByRole('button', { name: 'שליחת קוד', exact: true }).click();
  await page.getByLabel('קוד').fill('444444');
  await page.getByRole('button', { name: 'אימות', exact: true }).click();
  await expect(section).toHaveCount(0);
  await expect(page.getByText('new-address@example.com')).toBeVisible();
  expect(updates).toEqual([expect.objectContaining({ email: 'new-address@example.com' })]);
  expect(verified).toEqual([expect.objectContaining({ email: 'new-address@example.com', token: '444444', type: 'email_change' })]);
  await context.close();
});

test('w5. whatsapp consent starts off and not-now dismisses the prompt', async ({ browser }) => {
  const state = readState();
  const admin = adminClient();
  const user = await createUser(admin, state, process.env.E2E_STATE_FILE, 'p290');
  const session = await sessionFor(admin, user.email);
  const context = await signedInContext(browser, session);
  const page = await context.newPage();
  const answers = [];
  let saved = { whatsapp_opt_in: false, whatsapp_prompted_at: null };
  await page.route((url) => url.pathname.endsWith('/profiles'), (route) => {
    const target = route.request().url();
    const body = route.request().postData() ?? '';
    if (route.request().method() === 'OPTIONS') return route.fallback();
    if (!target.includes('whatsapp_prompted_at') && !body.includes('whatsapp_prompted_at')) return route.fallback();
    if (route.request().method() === 'PATCH') {
      const patch = route.request().postDataJSON();
      answers.push(patch);
      saved = { ...saved, ...patch };
      return json(route, 200, saved);
    }
    return json(route, 200, saved);
  });

  await page.goto('profile');
  await expect(page.getByRole('heading', { name: 'עדכונים בווטסאפ' })).toBeVisible();
  await page.getByRole('button', { name: 'לא עכשיו' }).click();
  await expect(page.getByRole('heading', { name: 'עדכונים בווטסאפ' })).toHaveCount(0);
  await expect.poll(() => answers.length).toBe(1);
  expect(answers[0].whatsapp_opt_in).toBe(false);
  expect(typeof answers[0].whatsapp_prompted_at).toBe('string');
  await context.close();
});
