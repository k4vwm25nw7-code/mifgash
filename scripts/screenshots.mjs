// Captures 390x844 @2x screenshots of the main screens (plus my-bookings with
// lessons, empty and loading, the tab bar per viewer, favorites and the tutor
// dashboard) with headless Chrome over raw CDP (Node's
// built-in WebSocket). Signed-in screens use fixture
// users: unsigned local sessions, injected only into trusted origins, that the
// live API would reject. Browser REST and RPC calls (role lookups included) are
// answered locally: real demo tutors with their real lesson types and hours,
// plus fixtures (users, their families, the screenshot tutor and its calendar,
// bookings, busy ranges, reviews) generated relative to now. Avatar images are served from
// scripts/assets, matched by their ?v= file hash. Browser auth calls are blocked.
// The script only reads demo tutors with the anon key; nothing is written to
// the live database. Chrome is cleaned up on completion or interruption.
//
// Usage: node scripts/screenshots.mjs [--url http://localhost:3000/] [--out DIR] [--store]
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { addDays, computeSlots, jerusalemDay, MUSIC_SUBJECTS, weekdayOf, zonedToUtc } from '../src/lib/domain.ts';

import { anonClient, SUPABASE_URL } from './lib/supabase-admin.mjs';

const { values: args } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:3000/' },
    out: { type: 'string', default: '/workspace/apps/mifgash-screens' },
    chrome: { type: 'string', default: '/usr/bin/google-chrome' },
    store: { type: 'boolean', default: false },
  },
});
const BASE = args.url.endsWith('/') ? args.url : `${args.url}/`;
// Local dev/preview servers and the Cloudflare Pages site (the auth redirect
// allow-list), plus spare local ports for other checkouts' servers.
const TRUSTED_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:8081',
  'http://localhost:8124',
  'http://localhost:8141',
  'https://comen-il.pages.dev',
  'https://mifgash-il.pages.dev',
];
const ORIGIN = new URL(BASE).origin;
if (!TRUSTED_ORIGINS.includes(ORIGIN)) {
  console.error(`Refusing to inject sessions into untrusted origin ${ORIGIN}`);
  process.exit(1);
}
// Demo avatars by the ?v= hash the seed puts in their photo_url.
const AVATAR_FILES = new Map(
  [1, 2].map((n) => {
    const file = readFileSync(new URL(`./assets/demo-avatar-${n}.jpg`, import.meta.url));
    return [createHash('sha256').update(file).digest('hex').slice(0, 12), file];
  }),
);
const AVATAR_PREFIX = '/storage/v1/object/public/avatars/';
const avatarUrl = (id) => `${SUPABASE_URL}${AVATAR_PREFIX}${id}/avatar.jpg?v=${[...AVATAR_FILES.keys()][0]}`;
const STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
const CDP_TIMEOUT = 5000;
const stop = new AbortController();
const { signal } = stop;

class Cdp {
  #id = 0;
  #pending = new Map();
  #handlers = new Map();
  constructor(ws) {
    this.ws = ws;
    ws.addEventListener('error', () => stop.abort(new Error('Chrome CDP socket failed')));
    ws.addEventListener('close', () => stop.abort(new Error('Chrome CDP socket closed')));
    ws.addEventListener('message', async (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.method) await this.#handlers.get(msg.method)?.(msg.params);
        else this.#pending.get(msg.id)?.(msg);
      } catch {
        stop.abort(new Error('Could not handle a Chrome CDP message'));
      }
    });
  }
  static async connect(url) {
    const connecting = AbortSignal.any([signal, AbortSignal.timeout(CDP_TIMEOUT)]);
    connecting.throwIfAborted();
    const ws = new WebSocket(url);
    // Install the socket handlers before waiting for it to open.
    const cdp = new Cdp(ws);
    try {
      await new Promise((resolve, reject) => {
        ws.addEventListener('open', resolve, { once: true, signal: connecting });
        connecting.addEventListener('abort', () => reject(connecting.reason), { once: true });
      });
      return cdp;
    } catch (error) {
      ws.close();
      throw error;
    }
  }
  on(method, handler) {
    this.#handlers.set(method, handler);
  }
  async send(method, params = {}) {
    signal.throwIfAborted();
    if (this.ws.readyState !== WebSocket.OPEN) throw new Error('Chrome CDP socket is not open');
    const id = ++this.#id;
    return new Promise((resolve, reject) => {
      const finish = (error, value) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        this.#pending.delete(id);
        if (error) reject(error);
        else resolve(value);
      };
      const abort = () => finish(signal.reason);
      const timer = setTimeout(() => finish(new Error(`${method} timed out`)), CDP_TIMEOUT);
      signal.addEventListener('abort', abort, { once: true });
      this.#pending.set(id, (msg) =>
        finish(msg.error && new Error(`${method} failed (CDP ${msg.error.code})`), msg.result),
      );
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch {
        finish(new Error(`Could not send ${method} to Chrome`));
      }
    });
  }
  async eval(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      const text = exceptionDetails.exception?.description ?? JSON.stringify(exceptionDetails);
      throw new Error(`Chrome page evaluation failed: ${text}`);
    }
    return result.value;
  }
}

function launchChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'mifgash-chrome-'));
  const proc = spawn(
    args.chrome,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--lang=he-IL',
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let cdp;
  let closed = false;
  proc.on('error', () => stop.abort(new Error('Could not launch or signal Chrome')));
  const exited = new Promise((resolve) =>
    proc.once('close', () => {
      closed = true;
      stop.abort(new Error('Chrome exited'));
      resolve();
    }),
  );
  const kill = (sig) => {
    if (proc.pid && proc.exitCode === null && proc.signalCode === null && !closed) proc.kill(sig);
  };
  const connect = async () => {
    const portFile = join(profile, 'DevToolsActivePort');
    let port;
    for (let i = 0; i < 100; i++) {
      signal.throwIfAborted();
      if (existsSync(portFile)) port = readFileSync(portFile, 'utf8').split('\n')[0];
      if (port) break;
      await sleep(100, undefined, { signal });
    }
    if (!/^\d+$/.test(port ?? '')) throw new Error('Chrome debugger did not start');
    const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
      method: 'PUT',
      signal: AbortSignal.any([signal, AbortSignal.timeout(CDP_TIMEOUT)]),
    });
    if (!res.ok) throw new Error(`Chrome debugger returned HTTP ${res.status}`);
    const target = await res.json();
    cdp = await Cdp.connect(target.webSocketDebuggerUrl);
    return cdp;
  };
  const close = async () => {
    cdp?.ws.close();
    kill('SIGTERM');
    await Promise.race([exited, sleep(2000, undefined, { ref: false })]);
    if (!closed) {
      kill('SIGKILL');
      await Promise.race([exited, sleep(2000, undefined, { ref: false })]);
    }
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    if (!closed) throw new Error('Chrome shutdown timed out');
  };
  return { connect, close, kill };
}

async function waitForText(cdp, texts, timeoutMs = 20000) {
  const check = `document.body && (${JSON.stringify(texts)}).every((t) => document.body.innerText.includes(t))`;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await cdp.eval(check)) return;
    await sleep(250, undefined, { signal });
  }
  // Report only the route and missing markers: page text can hold private data.
  const missing = await cdp.eval(
    `document.body ? (${JSON.stringify(texts)}).filter((t) => !document.body.innerText.includes(t)) : ${JSON.stringify(texts)}`,
  );
  const route = await cdp.eval('location.pathname');
  throw new Error(`Timed out on ${route} waiting for: ${missing.join(', ')}`);
}

// Visible photos must have loaded before a capture (the browser serves them
// from the fixture handler, so this is quick).
async function waitForImages(cdp, timeoutMs = 20000) {
  const check = `[...document.images]
    .filter((img) => img.getBoundingClientRect().top < innerHeight)
    .every((img) => img.complete && img.naturalWidth > 0)`;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await cdp.eval(check)) return;
    await sleep(250, undefined, { signal });
  }
  throw new Error('Timed out waiting for images');
}

// Heebo swaps in after first paint and reflows the text, so wait for every
// weight before tapping (a tap point measured earlier can miss) or capturing.
// Short synchronous polls, like waitForText, so no evaluation spans a reload.
// Each poll requests every weight (a face no text uses yet, like 400 on the
// loading screen, would otherwise never load) without awaiting the promise.
async function waitForFonts(cdp, timeoutMs = 20000) {
  const check = `['400', '500', '700'].every((w) => {
    void document.fonts.load(w + ' 16px Heebo').catch(() => {});
    return [...document.fonts].some((f) =>
      f.family.replace(/"/g, '') === 'Heebo' && String(f.weight) === w && f.status === 'loaded');
  })`;
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await cdp.eval(check)) return;
    await sleep(250, undefined, { signal });
  }
  throw new Error('Timed out waiting for the Heebo font');
}

async function navigate(cdp, path) {
  const { errorText } = await cdp.send('Page.navigate', { url: new URL(path, BASE).href });
  if (errorText) throw new Error('Chrome could not navigate to the screenshot page');
}

// Taps the center of the innermost element whose text starts with `text`
// (a real pointer event, like a finger), scrolled into view first.
async function tap(cdp, text) {
  const point = await cdp.eval(`(() => {
    const all = [...document.querySelectorAll('body *')].filter((el) => el.textContent.trim().startsWith(${JSON.stringify(text)}));
    const el = all.find((e) => ![...e.children].some((c) => all.includes(c)));
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!point) throw new Error(`Nothing to tap: ${text}`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await cdp.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }
}

// Prefer when several nodes share the same visible text (e.g. domain tiles).
async function tapAria(cdp, label) {
  const point = await cdp.eval(`(() => {
    const el = document.querySelector('[aria-label=${JSON.stringify(label)}]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!point) throw new Error(`Nothing to tap (aria-label): ${label}`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await cdp.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }
}

// The filter sheet footer; waits for the live count for the current query.
async function tapShowResults(cdp, count, timeoutMs = 25000) {
  const label = count === 1 ? 'הצגת מורה אחד' : `הצגת ${count} מורים`;
  await waitForText(cdp, [label], timeoutMs);
  await tap(cdp, label);
}

const VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };
const STORE_IOS_VIEWPORT = { width: 430, height: 932, deviceScaleFactor: 3, mobile: true };
const STORE_ANDROID_VIEWPORT = { width: 360, height: 640, deviceScaleFactor: 3, mobile: true };

// Grows the viewport to the page's full height (header plus the whole
// scrolled content), so one shot can show more than a phone screen.
async function growToContent(cdp, viewport) {
  const height = await cdp.eval(`(() => {
    const scroller = [...document.querySelectorAll('body *')]
      .filter((e) => e.scrollHeight > e.clientHeight && getComputedStyle(e).overflowY !== 'visible')
      .sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    if (!scroller) return document.documentElement.scrollHeight;
    return Math.ceil(scroller.getBoundingClientRect().top + scroller.scrollHeight);
  })()`);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    ...viewport,
    height: Math.max(viewport.height, height),
  });
}

// before: optional async step after waitFor (tap, scroll), then waitAfter.
// absent: texts the shot must not show.
// untruncated: texts that, where shown, must fit their box (no ellipsis).
// fullHeight: capture the whole page instead of one phone screen.
// Scrolls the leaf element whose text is exactly text to the top of the viewport.
async function scrollToText(cdp, text) {
  const found = await cdp.eval(`(() => {
    const el = [...document.querySelectorAll('div')].find((e) => e.children.length === 0 && e.textContent.trim() === ${JSON.stringify(text)});
    if (!el) return false;
    el.scrollIntoView({ block: 'start' });
    return true;
  })()`);
  if (!found) throw new Error(`Text not found to scroll to: ${text}`);
  await sleep(400, undefined, { signal });
}

async function shoot(
  cdp,
  name,
  {
    path,
    session,
    waitFor,
    before,
    waitAfter = [],
    absent = [],
    untruncated = [],
    fullHeight = false,
    images = true,
    viewport = VIEWPORT,
    outPath = join(args.out, `${name}.png`),
  },
) {
  await cdp.send('Emulation.setDeviceMetricsOverride', viewport);
  await navigate(cdp, '');
  await waitForText(cdp, ['COMEN']);
  // The origin check runs in the same evaluation as the write, so a redirect
  // after load cannot receive the session.
  const injected = await cdp.eval(`(() => {
    if (location.origin !== ${JSON.stringify(ORIGIN)}) return false;
    localStorage.clear();
    ${session ? `localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(JSON.stringify(session))});` : ''}
    return true;
  })()`);
  if (!injected) throw new Error('Page left the trusted origin; session not injected');
  await navigate(cdp, path);
  await waitForText(cdp, waitFor);
  await waitForFonts(cdp);
  if (before) {
    await before();
    await waitForText(cdp, waitAfter);
  }
  const shown = await cdp.eval(`(${JSON.stringify(absent)}).filter((t) => document.body.innerText.includes(t))`);
  if (shown.length) throw new Error(`${name} shows text it must not: ${shown.join(', ')}`);
  const cut = await cdp.eval(`(() => {
    const texts = new Set(${JSON.stringify(untruncated)});
    return [...document.querySelectorAll('div')]
      .filter((e) => e.children.length === 0 && texts.has(e.textContent.trim()) && e.getClientRects().length > 0)
      .filter((e) => e.scrollWidth > e.clientWidth + 1)
      .map((e) => e.textContent.trim());
  })()`);
  if (cut.length) throw new Error(`${name} truncates: ${cut.join(', ')}`);
  if (fullHeight) await growToContent(cdp, viewport);
  if (images) await waitForImages(cdp);
  await sleep(500, undefined, { signal });
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  if (fullHeight) await cdp.send('Emulation.setDeviceMetricsOverride', viewport);
  writeFileSync(outPath, Buffer.from(data, 'base64'));
  console.log(`wrote ${outPath}`);
}

// A demo row as a regular pro for the store shots: the seed's " (דמו)" name
// suffix and "פרופיל הדגמה." bio prefix are dropped, and names too wide for a
// home card at the Android store width get a shorter surname.
const STORE_SHORT_NAMES = new Map([
  ['מאיה אברהם', 'מאיה רון'],
  ['איתי מזרחי', 'איתי כץ'],
  ['דניאל שפירא', 'דניאל בר'],
]);
function storePro(row) {
  const name = row.display_name.replace(/\s*\(דמו\)\s*$/, '');
  return {
    ...row,
    is_demo: false,
    display_name: STORE_SHORT_NAMES.get(name) ?? name,
    bio: (row.bio ?? '').replace(/^\s*פרופיל הדגמה\.\s*/, ''),
  };
}
// Listing copy for two store pros: הדר אלון teaches yoga on the home list, and
// נועה כהן, a math teacher, is the profile and booking shown (first in the list,
// with הדר's photo and a WhatsApp number; הדר shows her initials instead).
const STORE_PROFILE_NAME = 'נועה כהן';
const STORE_YOGA_NAME = 'הדר אלון';
function storeListing(rows) {
  const pros = rows.map(storePro);
  const math = pros.find((row) => row.display_name === STORE_PROFILE_NAME);
  const yoga = pros.find((row) => row.display_name === STORE_YOGA_NAME);
  if (!math || !yoga?.photo_url) throw new Error(`Expected demo tutors ${STORE_PROFILE_NAME} and ${STORE_YOGA_NAME} with a photo; run npm run seed`);
  const profile = {
    ...math,
    photo_url: yoga.photo_url,
    whatsapp: math.phone,
    subjects: ['מתמטיקה'],
    levels: ['חטיבת ביניים', 'בגרויות'],
    bagrut_units: [],
    bio: 'מורה למתמטיקה עם 8 שנות ניסיון בהכנה לבגרות ובחטיבת הביניים. שיעורים פרטיים ברורים ומסודרים, עם תרגול לפי הקצב של כל תלמיד.',
  };
  const yogaPro = {
    ...yoga,
    photo_url: null,
    subjects: ['יוגה'],
    levels: ['מתחילים', 'מתקדמים'],
    bagrut_units: [],
    bio: 'מדריכת יוגה מוסמכת. שיעורים אישיים לחיזוק, גמישות ונשימה, בסטודיו או אצלך בבית.',
  };
  // Fixture stats give the last row the most lessons, so under "מומלצים" הדר is
  // the second home card, right after נועה.
  return [profile, ...pros.filter((row) => row !== math && row !== yoga), yogaPro];
}

// The dashboard and admin show examples, never real booking notes.
const PENDING_NAME = 'אורי גולן';
// Store listings show a plain name instead of the screenshot label.
const FIXTURE_TUTOR_NAME = args.store ? 'מיכל שגיא' : 'מורה לצילום מסך';
const FIXTURE_NOTE = 'היי, אשמח לשיעור הכנה לבגרות 5 יחידות במתמטיקה.';
const FIXTURE_CONTACT = { phone: '+972500000000', email: 'screenshot-tutor@example.com', whatsapp: '+972500000000' };
const TUTOR_FIELDS = {
  display_name: FIXTURE_TUTOR_NAME,
  bio: 'מורה למתמטיקה ולפיזיקה, 6 שנות ניסיון.',
  subjects: ['מתמטיקה', 'פיזיקה'],
  levels: ['חטיבת ביניים', 'בגרויות'],
  bagrut_units: [],
  regions: ['תל אביב', 'אונליין'],
  online: true,
  in_person: true,
  // תל אביב - יפו, 10 km.
  base_locality_id: 5000,
  radius_km: 10,
  extra_locality_ids: [],
  excluded_locality_ids: [],
  coverage_locality_ids: [],
  at_home: false,
  gender: null,
};
const SETTINGS = { buffer_min: 15, horizon_days: 30, min_notice_hours: 12, cancel_window_hours: 24, auto_confirm: false };
const fixtureTutor = (id, name, status) => ({
  ...TUTOR_FIELDS, ...FIXTURE_CONTACT, ...SETTINGS, id, display_name: name, photo_url: avatarUrl(id), price_ils: 120, status, is_demo: false,
});
const fixtureId = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
// A signed-in session for a fixture user. The token is unsigned, so it is
// useless against the live API; every request carrying it is answered locally.
function fixtureUser(n, role) {
  const id = fixtureId(n);
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const email = `screenshot-${role}@example.com`;
  const user = {
    id,
    aud: 'authenticated',
    role: 'authenticated',
    email,
    app_metadata: { provider: 'email' },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  const accessToken = [
    base64url({ alg: 'none', typ: 'JWT' }),
    base64url({ sub: id, role: 'authenticated', aud: 'authenticated', email, exp }),
    'fixture',
  ].join('.');
  return {
    id,
    role,
    session: {
      access_token: accessToken,
      refresh_token: 'fixture',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: exp,
      user,
    },
  };
}
const hm = (hhmm) => hhmm.split(':').map(Number).reduce((h, m) => h * 60 + m);
// Each fixture user is the parent of a family of one with one student
// profile, except `parent`, whose family has two students, a second parent
// and a child login. By user id: { profiles, members }.
const FAMILY_PARENT_NAME = 'רונית כהן';
function familyFixtures(users) {
  const families = new Map();
  Object.values(users).forEach((u, i) => {
    const familyId = fixtureId(700 + i);
    families.set(u.id, {
      profiles: [{ id: fixtureId(800 + i), family_id: familyId, name: 'תלמיד/ה' }],
      members: [{ user_id: u.id, family_id: familyId, role: 'parent', student_profile_id: null, name: '' }],
    });
  });
  const family = families.get(users.parent.id);
  const [{ id: noa, family_id: familyId }] = family.profiles;
  family.profiles = [
    { id: noa, family_id: familyId, name: 'נועה' },
    { id: fixtureId(850), family_id: familyId, name: 'יואב' },
  ];
  family.members = [
    { ...family.members[0], name: FAMILY_PARENT_NAME },
    { user_id: fixtureId(851), family_id: familyId, role: 'parent', student_profile_id: null, name: 'אבי כהן' },
    { user_id: fixtureId(852), family_id: familyId, role: 'child', student_profile_id: noa, name: 'נועה' },
  ];
  return families;
}
const REVIEWS = [
  { rating: 5, body: 'הסבירה סבלנית וברורה, הבת שלי עלתה ב-20 נקודות במבחן.' },
  { rating: 5, body: 'שיעורים מסודרים ותמיד בזמן.' },
  { rating: 4, body: 'עזרה מאוד לקראת הבגרות.' },
];

// Everything the browser may ask for. Times are relative to now, in Israel time.
function buildFixtures(demos, demoCalendar, { tutor, student: studentUser }, learnerProfile, studentProfileId) {
  const now = new Date();
  const today = jerusalemDay(now);
  // On Friday and Saturday the rest of the week is past, so the lessons go in
  // next week and the dashboard shot moves forward one week.
  const nextWeek = weekdayOf(today) >= 5;
  const weekStart = addDays(today, -weekdayOf(today) + (nextWeek ? 7 : 0));
  const lessonTypes = [
    { id: fixtureId(11), tutor_id: tutor.id, name: 'שיעור קצר', minutes: 45, price_ils: 100 },
    { id: fixtureId(12), tutor_id: tutor.id, name: 'שיעור פרטי', minutes: 60, price_ils: 120 },
    { id: fixtureId(13), tutor_id: tutor.id, name: 'שיעור כפול', minutes: 90, price_ils: 170 },
  ];
  const rules = [0, 1, 2, 3, 4]
    .flatMap((weekday) => [[weekday, '16:00', '19:00'], [weekday, '19:30', '21:30']])
    .concat([[5, '09:00', '13:00']])
    .map(([weekday, from, to], i) => ({ id: fixtureId(100 + i), tutor_id: tutor.id, weekday, start_min: hm(from), end_min: hm(to) }));
  const timeOff = [{ id: fixtureId(200), tutor_id: tutor.id, first_day: addDays(today, 21), last_day: addDays(today, 24) }];
  // A week of lessons for the dashboard and admin; only future ones may still be pending.
  const week = [[0, '16:00', 1], [0, '19:30', 2], [1, '17:00', 1], [2, '16:00', 0], [2, '18:00', 1], [3, '19:30', 2], [4, '16:30', 1], [5, '10:00', 1]];
  // Every third lesson (the pending ones among them) was booked by a parent.
  const students = ['דנה לוי', 'נועה כהן', 'איתי מזרחי'];
  const bookings = week.map(([offset, time, type], i) => {
    const day = addDays(weekStart, offset);
    const start = zonedToUtc(day, hm(time));
    const lt = lessonTypes[type];
    return {
      id: fixtureId(300 + i),
      student_profile_id: fixtureId(400 + (i % 3)),
      student_name: students[i % 3],
      // Store shots skip the family-era "booked by a parent" line.
      booked_by_name: i % 3 === 1 && !args.store ? FAMILY_PARENT_NAME : '',
      tutor_id: tutor.id,
      lesson_type_id: lt.id,
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + lt.minutes * 60_000).toISOString(),
      note: i === 0 ? FIXTURE_NOTE : '',
      status: start > now && i % 3 === 1 ? 'pending' : 'confirmed',
      created_at: now.toISOString(),
      cancel_window_hours: SETTINGS.cancel_window_hours,
      tutors: {
        display_name: FIXTURE_TUTOR_NAME,
        photo_url: avatarUrl(tutor.id),
        ...FIXTURE_CONTACT,
        online: TUTOR_FIELDS.online,
        in_person: TUTOR_FIELDS.in_person,
        regions: TUTOR_FIELDS.regions,
        base_locality: null,
      },
      lesson_types: { name: lt.name },
    };
  });
  // The my-bookings student: two upcoming lessons (confirmed first, so it can
  // be expanded by its status) and two past ones (one reviewable, one cancelled).
  const lessons = [[1, '17:00', 1, 'confirmed'], [3, '18:00', 0, 'pending'], [-6, '16:00', 1, 'confirmed'], [-2, '19:30', 2, 'cancelled']];
  const studentBookings = lessons.map(([offset, time, type, status], i) => {
    const start = zonedToUtc(addDays(today, offset), hm(time));
    const lt = lessonTypes[type];
    return {
      ...bookings[0],
      id: fixtureId(600 + i),
      student_profile_id: learnerProfile,
      lesson_type_id: lt.id,
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + lt.minutes * 60_000).toISOString(),
      note: '',
      status,
      lesson_types: { name: lt.name },
    };
  });
  // The demo tutor is busy at 17:00 most days, so the slot grid shows a gap.
  const demo = demos[0];
  const busy = Array.from({ length: 30 }, (_, i) => addDays(today, i))
    .filter((_, i) => i % 3 !== 2)
    .map((day) => {
      const start = zonedToUtc(day, hm('17:00'));
      return { busy_from: start.toISOString(), busy_to: new Date(start.getTime() + 75 * 60_000).toISOString() };
    });
  const firstType = demoCalendar.lessonTypes[0];
  const searchDay = [1, 2, 3].map((i) => addDays(today, i)).find((day) => weekdayOf(day) <= 4);
  const bookable = Array.from({ length: demo.horizon_days }, (_, i) => addDays(today, i))
    .flatMap((day) =>
      computeSlots({
        day,
        now,
        lessonMinutes: firstType.minutes,
        rules: demoCalendar.rules,
        timeOff: [],
        busy: busy.map((b) => ({ start: b.busy_from, end: b.busy_to })),
        settings: demo,
      }),
    );
  if (bookable.length === 0) throw new Error('The demo tutor has no free slots; run npm run seed');
  return {
    today,
    nextWeek,
    weekStart,
    demo,
    demoCalendar,
    dashboardTutor: fixtureTutor(tutor.id, FIXTURE_TUTOR_NAME, 'approved'),
    pending: fixtureTutor(fixtureId(1), PENDING_NAME, 'pending'),
    calendars: {
      [demo.id]: { lesson_types: demoCalendar.lessonTypes, availability_rules: demoCalendar.rules, time_off: [] },
      [tutor.id]: { lesson_types: lessonTypes, availability_rules: rules, time_off: timeOff },
    },
    reviews: REVIEWS.map((r, i) => ({
      id: fixtureId(500 + i),
      tutor_id: demo.id,
      rating: r.rating,
      body: r.body,
      student_first_name: ['דנה', 'יוסי', 'מיה'][i],
      created_at: new Date(now - (i + 1) * 9 * 86_400_000).toISOString(),
      updated_at: i === 1 ? new Date(now - 2 * 86_400_000).toISOString() : null,
    })),
    tutorStats: demos.map((d, i) => ({
      tutor_id: d.id,
      review_count: i === 0 ? 12 : i < 4 ? REVIEWS.length : 0,
      rating_avg: i === 0 ? 4.8 : i < 4 ? 4.67 : null,
      completed_lessons: i === 0 ? 24 : i * 2,
      students: i === 0 ? 8 : Math.min(i, 5),
      next_free_at: i === 0 ? (bookable[0]?.toISOString() ?? null) : null,
    })),
    myReviews: [],
    bookings,
    studentBookings,
    busy,
    bookStart: bookable[0].toISOString(),
    bookType: firstType,
    // The first Sunday-Thursday after today (demo tutors work then), and the
    // tutors free that day: every other demo.
    searchDay,
    availableOnSearchDay: demos.filter((_, i) => i % 2 === 0).map((d) => d.id),
    // Ids the profile badges with "פנוי השבוע", and the home week filter.
    availableThisWeek: demos.filter((_, i) => i % 2 === 0).map((d) => d.id),
    // The student's saved tutors, newest first: an academic and a music demo.
    favorites: [false, true]
      .map((music) => demos.find((d) => d.subjects.some((s) => MUSIC_SUBJECTS.includes(s)) === music))
      .map((t, i) => ({
        student_profile_id: studentProfileId,
        created_at: new Date(now - (i + 1) * 86_400_000).toISOString(),
        tutors: t,
      })),
    tutorAlerts: [
      {
        id: fixtureId(720),
        user_id: studentUser.id,
        domain: 'academic',
        subjects: ['מתמטיקה'],
        levels: ['בגרויות'],
        locality: null,
        mode: 'online',
        max_price: 150,
        active: true,
        created_at: new Date(now - 86_400_000).toISOString(),
      },
    ],
  };
}

// Quoted Postgres array literal, the form pgArrayLiteral emits for `cs` and `ov`.
function quotedPgArray(literal) {
  if (!literal.startsWith('{') || !literal.endsWith('}')) return null;
  const values = [];
  const body = literal.slice(1, -1);
  for (let i = 0; i < body.length; ) {
    if (body[i] !== '"') return null;
    let value = '';
    i += 1;
    while (i < body.length) {
      if (body[i] === '\\') {
        value += body[i + 1] ?? '';
        i += 2;
        continue;
      }
      if (body[i] === '"') break;
      value += body[i];
      i += 1;
    }
    if (body[i] !== '"') return null;
    i += 1;
    values.push(value);
    if (i === body.length) break;
    if (body[i] !== ',') return null;
    i += 1;
  }
  return values;
}

function matchesArrayFilter(values, raw) {
  const dot = raw.indexOf('.');
  if (dot < 0) return true;
  const op = raw.slice(0, dot);
  if (op !== 'ov' && op !== 'cs') return true;
  const list = quotedPgArray(raw.slice(dot + 1));
  if (!list) return false;
  return op === 'ov' ? values.some((v) => list.includes(v)) : list.every((v) => values.includes(v));
}

// Domain browse uses subjects=ov.{...}; subject, level and region chips use cs.
function matchesBrowseFilters(row, params) {
  for (const [column, field] of [
    ['subjects', 'subjects'],
    ['levels', 'levels'],
    ['regions', 'regions'],
  ]) {
    for (const raw of params.getAll(column)) {
      if (!matchesArrayFilter(row[field], raw)) return false;
    }
  }
  return true;
}

// Requests of users.waiting stay paused (in flight) until released, so the
// screen shows its loading state for as long as the shot needs.
const held = [];
let onHeld = () => {};

async function releaseHeld(cdp) {
  for (const requestId of held.splice(0)) {
    // A navigation may already have cancelled it.
    await cdp.send('Fetch.failRequest', { requestId, errorReason: 'Aborted' }).catch(() => {});
  }
}

// Read-only and public; pages because PostgREST caps rows per request.
async function loadLocalities(anon) {
  const all = [];
  for (;;) {
    const { data, error } = await anon
      .from('localities')
      .select('id, name_he, district, population, lat, lng')
      .order('id')
      .range(all.length, all.length + 999);
    if (error) throw new Error('Could not load localities');
    if (data.length === 0) return all;
    all.push(...data);
  }
}

// The fixture user a request is made as (the unsigned token's subject).
function viewerOf(request) {
  const auth = request.headers.Authorization ?? request.headers.authorization ?? '';
  const payload = auth.replace(/^Bearer /, '').split('.')[1];
  if (!payload) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString()).sub ?? null;
  } catch {
    return null;
  }
}

async function serveFixtures(cdp, demos, fx, users) {
  const { tutor, waiting, learner, student } = users;
  const tutorAlerts = [...(fx.tutorAlerts ?? [])];
  const roles = new Map(Object.values(users).map((u) => [`eq.${u.id}`, u.role]));
  const byToken = new Map(Object.values(users).map((u) => [`Bearer ${u.session.access_token}`, u]));
  const profileOf = (user) => fx.families.get(user.id).profiles[0].id;
  const cors = [
    { name: 'Access-Control-Allow-Origin', value: ORIGIN },
    { name: 'Access-Control-Allow-Headers', value: '*' },
    { name: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' },
  ];
  const tutorsById = [...demos, fx.dashboardTutor];
  cdp.on('Fetch.requestPaused', async ({ requestId, request }) => {
    const { pathname, searchParams: params } = new URL(request.url);
    const id = params.get('id');
    const status = params.get('status');
    const tutorFilter = params.get('tutor_id')?.replace(/^eq\./, '');
    const offset = Number(params.get('offset') ?? 0);
    const profileFilter = params.get('student_profile_id');
    const caller = byToken.get(request.headers.Authorization ?? request.headers.authorization);
    let rows;
    if (request.method === 'OPTIONS') {
      await cdp.send('Fetch.fulfillRequest', { requestId, responseCode: 204, responseHeaders: cors });
      return;
    }
    if (pathname.startsWith(AVATAR_PREFIX)) {
      const file = AVATAR_FILES.get(params.get('v'));
      if (!file) await cdp.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
      else {
        await cdp.send('Fetch.fulfillRequest', {
          requestId,
          responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'image/jpeg' }],
          body: file.toString('base64'),
        });
      }
      return;
    }
    if (pathname === '/rest/v1/bookings' && profileFilter === `eq.${profileOf(waiting)}`) {
      held.push(requestId);
      onHeld();
      return;
    }
    if (request.method === 'GET') {
      const table = pathname.replace('/rest/v1/', '');
      if (table === 'tutors') {
        if (id?.startsWith('eq.')) rows = tutorsById.filter((row) => id === `eq.${row.id}`);
        else if (status === 'eq.pending') rows = [fx.pending];
        else if (status === 'eq.approved') {
          const only = id?.startsWith('in.(') ? id.slice(4, -1).split(',') : null;
          const list = (only ? demos.filter((d) => only.includes(d.id)) : demos).filter((d) =>
            matchesBrowseFilters(d, params),
          );
          // Emulate an API cap below the requested page size.
          const limit = Math.min(3, Number(params.get('limit') ?? 3));
          rows = list.slice(offset, offset + limit);
        }
      }
      // The fixture pro keeps no private student list, weekly series or lesson marks.
      if (['tutor_students', 'tutor_lesson_series', 'tutor_lesson_entries', 'booking_lesson_marks'].includes(table)) {
        rows = [];
      }
      if (['lesson_types', 'availability_rules', 'time_off'].includes(table)) {
        if (tutorFilter) rows = fx.calendars[tutorFilter]?.[table] ?? [];
        else if (table === 'lesson_types' && id?.startsWith('eq.')) {
          rows = Object.values(fx.calendars).flatMap((c) => c.lesson_types).filter((t) => id === `eq.${t.id}`);
        }
      }
      // getMyRole asks for a single object, not an array.
      if (table === 'profiles' && roles.has(id) && params.get('select') === 'role,is_admin') {
        rows = { role: roles.get(id), is_admin: false };
      }
      if (table === 'profiles' && roles.has(id) && params.get('select') === 'whatsapp_opt_in') rows = { whatsapp_opt_in: false };
      if (table === 'in_app_notices') rows = [];
      // Already asked about WhatsApp notices, so the one-time prompt stays closed.
      if (table === 'profiles' && roles.has(id) && params.get('select') === 'whatsapp_opt_in,whatsapp_prompted_at') {
        rows = { whatsapp_opt_in: false, whatsapp_prompted_at: new Date().toISOString() };
      }
      // Single tutor (eq.) or the confirmed tutors of a student (in.(...)).
      if (table === 'tutor_private' && tutorFilter) {
        rows = tutorFilter.includes(tutor.id) ? [{ tutor_id: tutor.id, payment_url: 'https://payboxapp.com/screenshot' }] : [];
      }
      // The real (public) CBS list, loaded at startup; one row by id or all of it.
      if (table === 'localities') {
        if (id?.startsWith('eq.')) rows = fx.localities.filter((l) => id === `eq.${l.id}`);
        else rows = offset === 0 ? fx.localities : [];
      }
      // Favorites: every profile the viewer can access; optional student_profile_id filter.
      if (table === 'favorites') {
        const accessible = new Set((fx.families.get(caller?.id)?.profiles ?? []).map((p) => p.id));
        let saved = fx.favorites.filter((f) => accessible.has(f.student_profile_id));
        if (profileFilter?.startsWith('eq.')) {
          const pid = profileFilter.slice(3);
          saved = saved.filter((f) => f.student_profile_id === pid);
        }
        rows = params.get('select')?.includes('tutors') ? saved : saved.map((f) => ({ tutor_id: f.tutors.id }));
      }
      if (table === 'reviews' && tutorFilter) rows = tutorFilter === fx.demo.id ? fx.reviews : [];
      if (table === 'bookings') {
        if (profileFilter === `eq.${profileOf(learner)}`) rows = offset === 0 ? fx.studentBookings : [];
        else rows = offset === 0 && (!tutorFilter || tutorFilter === tutor.id) && !profileFilter ? fx.bookings : [];
      }
      // What RLS shows the caller: its own family.
      if (table === 'student_profiles') rows = fx.families.get(caller?.id)?.profiles ?? [];
      if (table === 'family_members') rows = fx.families.get(caller?.id)?.members ?? [];
      if (table === 'tutor_alerts') {
        rows = tutorAlerts
          .filter((a) => a.user_id === caller?.id && a.active)
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
      }
    }
    if (request.method === 'DELETE') {
      const table = pathname.replace('/rest/v1/', '');
      const alertId = params.get('id')?.replace(/^eq\./, '');
      if (table === 'tutor_alerts' && alertId) {
        const n = tutorAlerts.length;
        for (let i = tutorAlerts.length - 1; i >= 0; i--) {
          if (tutorAlerts[i].id === alertId && tutorAlerts[i].user_id === caller?.id) tutorAlerts.splice(i, 1);
        }
        rows = n === tutorAlerts.length ? null : [];
      }
    }
    if (request.method === 'POST') {
      // Paged like the tutors list, with an emulated API cap of 3 rows.
      if (pathname === '/rest/v1/rpc/tutor_busy') {
        rows = fx.busy.slice(offset, offset + Math.min(3, Number(params.get('limit') ?? 3)));
      }
      if (pathname === '/rest/v1/rpc/tutors_available_on') rows = fx.availableOnSearchDay;
      if (pathname === '/rest/v1/rpc/tutors_available_week') rows = fx.availableThisWeek;
      if (pathname === '/rest/v1/rpc/my_reviewed_tutors') rows = [];
      // Fixture users block nobody and hide no reviews.
      if (pathname === '/rest/v1/rpc/block_relation') rows = 'none';
      if (['my_google_calendar_status', 'my_student_google_calendar_status'].some((fn) => pathname === `/rest/v1/rpc/${fn}`)) {
        rows = [{ connected: false, google_email: null, connected_at: null }];
      }
      if (['my_blocks', 'users_who_blocked_me', 'hidden_review_ids'].some((fn) => pathname === `/rest/v1/rpc/${fn}`)) rows = [];
      if (pathname === '/rest/v1/rpc/my_reviews') rows = fx.myReviews;
      if (pathname === '/rest/v1/rpc/tutor_stats') rows = fx.tutorStats.slice(offset, offset + Number(params.get('limit') ?? 1000));
      // peekInvite asks for a single object.
    }
    if (!rows) {
      await cdp.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
      return;
    }
    await cdp.send('Fetch.fulfillRequest', {
      requestId,
      responseCode: 200,
      responseHeaders: [...cors, { name: 'Content-Type', value: 'application/json' }],
      body: Buffer.from(JSON.stringify(rows)).toString('base64'),
    });
  });
  // Auth calls are not expected; failing them keeps the fixture sessions local.
  await cdp.send('Fetch.enable', {
    patterns: [
      { urlPattern: `${SUPABASE_URL}/rest/v1/*` },
      { urlPattern: `${SUPABASE_URL}/auth/v1/*` },
      { urlPattern: `${SUPABASE_URL}${AVATAR_PREFIX}*` },
    ],
  });
}
let chrome;
let closing;

function cleanup() {
  return closing ??= (async () => {
    try {
      await chrome?.close();
    } catch (error) {
      reportFailure(error);
    }
  })();
}

function reportFailure(error) {
  console.error(`Screenshots: ${error.message}`);
  process.exitCode ||= 1;
}

for (const [name, code] of [['SIGHUP', 129], ['SIGINT', 130], ['SIGTERM', 143]]) {
  process.on(name, () => {
    if (!process.exitCode) console.error(`Screenshots: interrupted by ${name}`);
    process.exitCode ||= code;
    stop.abort(new Error(`Interrupted by ${name}`));
    void cleanup();
  });
}
// Asynchronous cleanup must run before exit; exit itself is synchronous.
process.once('beforeExit', () => void cleanup());
process.once('exit', () => chrome?.kill('SIGKILL'));

try {
  mkdirSync(args.out, { recursive: true });
  const anon = anonClient();
  const { data: demoRows, error: demoError } = await anon
    .from('tutors')
    .select(
      'id, display_name, photo_url, bio, subjects, levels, bagrut_units, regions, online, in_person, price_ils, status, is_demo, ' +
        'phone, email, whatsapp, buffer_min, horizon_days, min_notice_hours, cancel_window_hours, auto_confirm, ' +
        'base_locality_id, radius_km, extra_locality_ids, excluded_locality_ids, coverage_locality_ids, at_home, gender',
    )
    .eq('is_demo', true)
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });
  if (demoError) throw new Error('Could not load real demo tutors');
  // Store shots show the booking flow, which demo tutors do not offer, so the
  // (local) fixtures serve them as regular pros there, with plain names and
  // bios (no demo label, which also keeps the home cards from truncating).
  const demos = args.store ? storeListing(demoRows) : demoRows;
  if (args.store) {
    for (const row of demos) {
      if (/דמו|הדגמה/.test(row.display_name + row.bio)) throw new Error(`Store fixture still shows a demo label: ${row.display_name}`);
    }
  }
  if (demos.length !== 13) throw new Error(`Expected 13 approved demo tutors, got ${demos.length}`);
  const [demo] = demos;
  if (!demo.photo_url || !demo.whatsapp) throw new Error('The first demo tutor has no photo or WhatsApp; run npm run seed');
  const [types, hours] = await Promise.all([
    anon.from('lesson_types').select('id, tutor_id, name, minutes, price_ils').eq('tutor_id', demo.id).order('minutes'),
    anon.from('availability_rules').select('id, tutor_id, weekday, start_min, end_min').eq('tutor_id', demo.id).order('weekday').order('start_min'),
  ]);
  if (types.error || hours.error || !types.data.length) throw new Error('Could not load the demo calendar; run npm run seed');
  const demoCalendar = { lessonTypes: types.data, rules: hours.data };

  signal.throwIfAborted();
  chrome = launchChrome();
  const cdp = await chrome.connect();
  const users = {
    student: fixtureUser(901, 'student'),
    tutor: fixtureUser(902, 'tutor'),
    adm: fixtureUser(903, 'admin'),
    waiting: fixtureUser(904, 'student'),
    learner: fixtureUser(905, 'student'),
    parent: fixtureUser(906, 'student'),
  };
  const { adm, student, tutor, waiting, learner, parent } = users;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', VIEWPORT);
  // Reduced motion skips the opening handshake intro, which covers the app.
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

  const families = familyFixtures(users);
  const fx = {
    ...buildFixtures(
      demos,
      demoCalendar,
      users,
      families.get(learner.id).profiles[0].id,
      families.get(student.id).profiles[0].id,
    ),
    families,
    localities: await loadLocalities(anon),
  };
  await serveFixtures(cdp, demos, fx, users);
  // The date as the filter sheet's day strip shows it.
  const [, searchMonth, searchDate] = fx.searchDay.split('-').map(Number);
  const searchLabel = `${searchDate}/${searchMonth}`;
  const [, weekEndMonth, weekEndDate] = addDays(fx.weekStart, 6).split('-').map(Number);
  const weekEndLabel = `${weekEndDate}/${weekEndMonth}`;
  const musicDemos = demos.filter((row) => row.subjects.some((s) => MUSIC_SUBJECTS.includes(s)));
  const academicDemo = demos.find((row) => !musicDemos.includes(row));
  if (musicDemos.length === 0 || !academicDemo) throw new Error('Expected academic and music demo tutors; run npm run seed');

  // Google Play / App Store phone shots, in listing order.
  const storeShots = () => [
    {
      file: '01-home',
      opts: {
        path: '',
        session: student.session,
        waitFor: ['COMEN', `נמצאו ${demos.length} בעלי מקצוע`, 'כל המקצועות', 'חיפוש', 'השיעורים שלי', demos[0].display_name, STORE_YOGA_NAME, 'יוגה'],
        untruncated: demos.map((row) => row.display_name),
      },
    },
    {
      file: '02-search',
      opts: {
        path: '',
        session: student.session,
        waitFor: [`נמצאו ${demos.length} בעלי מקצוע`, 'כל המקצועות'],
        images: false,
        before: async () => {
          await tap(cdp, 'כל המקצועות');
          await sleep(800, undefined, { signal });
          await waitForText(cdp, ['מוזיקה', 'לימודים', 'אופן הלימוד']);
        },
        waitAfter: ['מחיר לשיעור'],
      },
    },
    {
      file: '03-pro-profile',
      opts: {
        path: `tutor?id=${demo.id}`,
        session: student.session,
        waitFor: [demo.display_name, 'מתמטיקה', '₪', 'יצירת קשר', 'וואטסאפ', 'הזמנת שיעור'],
      },
    },
    {
      file: '04-booking',
      opts: {
        path: `tutor?id=${demo.id}`,
        session: student.session,
        waitFor: [demo.display_name, 'הזמנת שיעור'],
        before: () => tap(cdp, 'הזמנת שיעור'),
        waitAfter: ['בחירת מועד', 'שעון ישראל'],
      },
    },
    {
      file: '05-my-lessons',
      opts: {
        path: 'my-bookings',
        session: learner.session,
        waitFor: ['השיעורים שלי', 'השיעור הבא', FIXTURE_TUTOR_NAME],
        before: () => tap(cdp, 'מאושר'),
        waitAfter: ['שינוי מועד', 'לקישור התשלום של בעל המקצוע'],
      },
    },
    {
      file: '06-pro-dashboard',
      opts: {
        path: 'dashboard',
        session: tutor.session,
        waitFor: ['לוח ניהול', 'ממתינות לאישור'],
      },
    },
    {
      file: '07-profile-alerts',
      opts: {
        path: 'profile',
        session: student.session,
        waitFor: ['ההתראות שלי', 'צור', 'מתמטיקה'],
        before: async () => {
          const found = await cdp.eval(`(() => {
            const button = document.querySelector('[aria-label="צור התראה"]');
            if (!button) return false;
            button.scrollIntoView({ block: 'center' });
            return true;
          })()`);
          if (!found) throw new Error('Profile shows no create-alert button');
          await sleep(400, undefined, { signal });
        },
      },
    },
  ];

  if (args.store) {
    // No demo labels, manual calendar button or family switcher in a listing.
    const STORE_ABSENT = ['(דמו)', 'פרופיל הדגמה', 'מורה לדוגמה', 'הוספה ליומן', 'החלפת פרופיל', 'משפחה'];
    for (const { subdir, viewport } of [
      { subdir: 'ios-6.7', viewport: STORE_IOS_VIEWPORT },
      { subdir: 'android-phone', viewport: STORE_ANDROID_VIEWPORT },
    ]) {
      const dir = join(args.out, subdir);
      mkdirSync(dir, { recursive: true });
      for (const { file, opts } of storeShots()) {
        await shoot(cdp, file, {
          ...opts,
          absent: [...(opts.absent ?? []), ...STORE_ABSENT],
          viewport,
          outPath: join(dir, `${file}.png`),
        });
      }
    }
  } else {
  await shoot(cdp, '1-browse', { path: '', waitFor: [`נמצאו ${demos.length} בעלי מקצוע`, 'כל המקצועות', 'מתי שנוח', ...demos.map((row) => row.display_name)] });
  await shoot(cdp, 'v4-browse-music', {
    path: '',
    waitFor: ['כל המקצועות', `נמצאו ${demos.length} בעלי מקצוע`],
    before: async () => {
      await tap(cdp, 'כל המקצועות');
      await sleep(800, undefined, { signal });
      await waitForText(cdp, ['מוזיקה', 'לימודים', 'אופן הלימוד']);
      // The music tile’s hint is unique on the sheet (domain chips are not on browse).
      await tap(cdp, 'כלי נגינה, שירה ותאוריה');
      await tapShowResults(cdp, musicDemos.length);
      await waitForText(cdp, [`נמצאו ${musicDemos.length} מורים`, ...musicDemos.map((row) => row.display_name)]);
      const leaked = await cdp.eval(`document.body.innerText.includes(${JSON.stringify(academicDemo.display_name)})`);
      if (leaked) throw new Error('Music filter still shows an academic tutor');
    },
    waitAfter: [`נמצאו ${musicDemos.length} מורים`, musicDemos[0].display_name],
  });
  await shoot(cdp, '2-tutor-profile', {
    path: `tutor?id=${demo.id}`,
    waitFor: [demo.display_name, '₪', 'ביקורות', 'יצירת קשר', 'וואטסאפ'],
  });
  await shoot(cdp, 'v2-tutor-slots', {
    path: `tutor?id=${demo.id}`,
    waitFor: [demo.display_name, 'הזמנת שיעור'],
    // The slots live in the booking sheet behind the sticky CTA.
    before: () => tap(cdp, 'הזמנת שיעור'),
    waitAfter: ['בחירת מועד', 'שעון ישראל'],
  });
  await shoot(cdp, 'v2-booking-confirm', {
    path: `book?type=${fx.bookType.id}&start=${encodeURIComponent(fx.bookStart)}`,
    session: student.session,
    waitFor: ['אישור הזמנה', demo.display_name, fx.bookType.name],
  });
  await shoot(cdp, 'v2-tutor-week', {
    path: 'dashboard',
    session: tutor.session,
    waitFor: ['לוח ניהול', 'שבוע'],
    // The pending strip sits above the week grid; show both without scrolling.
    before: async () => {
      if (fx.nextWeek) await tap(cdp, 'הבא');
    },
    waitAfter: [weekEndLabel, 'ממתינות לאישור'],
    fullHeight: true,
  });
  await shoot(cdp, 'v2-availability', {
    path: 'availability?section=hours,types',
    session: tutor.session,
    waitFor: ['שעות פעילות שבועיות', '16:00–19:00', 'שיעור כפול', 'כללי הזמנה'],
  });
  // The filter sheet with its day strip open and the live count on the button.
  await shoot(cdp, 'v2-search-date', {
    path: '',
    waitFor: [`נמצאו ${demos.length} בעלי מקצוע`, 'כל המקצועות'],
    before: async () => {
      await tap(cdp, 'כל המקצועות');
      await waitForText(cdp, ['אופן הלימוד', 'מחיר לשיעור', `הצגת ${demos.length} מורים`]);
      // Let the sheet finish rising so taps land where they were measured.
      await sleep(800, undefined, { signal });
      await tap(cdp, 'מתי');
      await waitForText(cdp, [searchLabel]);
      await tap(cdp, searchLabel);
    },
    waitAfter: [`הצגת ${fx.availableOnSearchDay.length} מורים`],
  });
  await shoot(cdp, 'v3-tutor-edit', {
    path: 'become-tutor',
    session: tutor.session,
    waitFor: ['הפרופיל המקצועי שלי', 'החלפת תמונה', 'כלי נגינה', 'טווח הגעה', 'יישובים', 'פרטי קשר (מוצגים לכולם)', 'זה גם מספר הוואטסאפ שלי'],
    fullHeight: true,
  });
  await shoot(cdp, '5-admin-pending', {
    path: 'admin',
    session: adm.session,
    waitFor: ['מורים ממתינים לאישור', PENDING_NAME, FIXTURE_NOTE],
  });
  // Upcoming lessons, the confirmed one expanded with payment and contact.
  await shoot(cdp, 'v5-my-bookings', {
    path: 'my-bookings',
    session: learner.session,
    waitFor: ['השיעורים שלי', 'השיעור הבא', 'קרובים (2)', 'עברו (2)', FIXTURE_TUTOR_NAME],
    before: () => tap(cdp, 'מאושר'),
    waitAfter: ['לקישור התשלום של המורה', 'ביטול השיעור', 'העברה למועד אחר'],
  });
  // The tab bar for each kind of viewer.
  await shoot(cdp, 'v6-tabs-student', {
    path: '',
    session: student.session,
    waitFor: [`נמצאו ${demos.length} בעלי מקצוע`, 'חיפוש', 'מועדפים', 'השיעורים שלי', 'פרופיל'],
  });
  await shoot(cdp, 'v6-tabs-tutor', {
    path: 'dashboard',
    session: tutor.session,
    waitFor: ['לוח ניהול', 'זמינות', 'פרופיל'],
  });
  await shoot(cdp, 'v6-tabs-profile-signed-out', {
    path: 'profile',
    waitFor: ['פרופיל', 'שליחת קוד התחברות', 'חיפוש', 'מועדפים', 'השיעורים שלי'],
  });
  // Favorites: the learner has none, the student two (hearts filled in search).
  await shoot(cdp, 'v7-favorites-empty', {
    path: 'favorites',
    session: learner.session,
    waitFor: ['מועדפים', 'עוד לא שמרת בעלי מקצוע.', 'חיפוש בעלי מקצוע'],
  });
  await shoot(cdp, 'v7-favorites', {
    path: 'favorites',
    session: student.session,
    waitFor: [...fx.favorites.map((f) => f.tutors.display_name)],
  });
  await shoot(cdp, 'v9-tutor-alert-cta', {
    path: '',
    session: student.session,
    waitFor: [`נמצאו ${demos.length} בעלי מקצוע`],
    before: async () => {
      await tapAria(cdp, 'סינון');
      await sleep(600, undefined, { signal });
      await waitForText(cdp, ['תחום']);
      await tap(cdp, 'מוזיקה');
      await sleep(400, undefined, { signal });
      await tap(cdp, 'הצגת');
      await waitForText(cdp, ['יצירת התראה']);
    },
  });
  await shoot(cdp, 'v9-tutor-alerts-profile', {
    path: 'profile',
    session: student.session,
    waitFor: ['ההתראות שלי', 'לימודים', 'מתמטיקה', 'בגרויות'],
  });
  await shoot(cdp, 'v8-sort-sheet', {
    path: '',
    session: student.session,
    waitFor: ['מיון: מומלצים', `נמצאו ${demos.length} בעלי מקצוע`],
    images: false,
    before: async () => {
      await tapAria(cdp, 'מיון');
      await sleep(800, undefined, { signal });
      await waitForText(cdp, ['מחיר: זול ליקר', 'פנוי הכי מוקדם']);
    },
  });
  await shoot(cdp, 'v8-reviews', {
    path: `tutor?id=${demo.id}`,
    waitFor: [demo.display_name, 'ביקורות', '★', 'דנה', 'נערך'],
    before: () => scrollToText(cdp, 'ביקורות'),
  });
  await shoot(cdp, 'v8-review-form', {
    path: 'my-bookings',
    session: learner.session,
    waitFor: ['השיעורים שלי', 'עברו (2)'],
    before: async () => {
      await tap(cdp, 'עברו (2)');
      await waitForText(cdp, ['אפשר לדרג']);
      const point = await cdp.eval(`(() => {
        const btn = [...document.querySelectorAll('[role="button"]')].find((el) =>
          el.textContent.includes('אפשר לדרג'),
        );
        if (!btn) return null;
        btn.scrollIntoView({ block: 'center' });
        const r = btn.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      })()`);
      if (!point) throw new Error('Reviewable past lesson card not found');
      for (const type of ['mousePressed', 'mouseReleased']) {
        await cdp.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
      }
      await waitForText(cdp, ['איך היה השיעור?']);
      await scrollToText(cdp, 'איך היה השיעור?');
    },
    waitAfter: ['איך היה השיעור?', 'שליחת ביקורת'],
  });
  await shoot(cdp, 'v7-favorites-search', {
    path: '',
    session: student.session,
    waitFor: [`נמצאו ${demos.length} בעלי מקצוע`, 'מועדפים'],
    before: async () => {
      const deadline = Date.now() + 20000;
      while (!(await cdp.eval(`document.querySelectorAll('[aria-pressed="true"][aria-label="הסרה ממועדפים"]').length === ${fx.favorites.length}`))) {
        if (Date.now() > deadline) throw new Error('Search shows no filled hearts for the saved tutors');
        await sleep(250, undefined, { signal });
      }
    },
  });
  // The fixture student has no bookings (only the tutor's list has rows).
  await shoot(cdp, 'states-empty', {
    path: 'my-bookings',
    session: student.session,
    waitFor: ['השיעורים שלי', 'אין שיעורים קרובים.', 'חיפוש בעלי מקצוע'],
  });
  // The tutor's pending lessons: whom each is with, and the parent who booked it.
  await shoot(cdp, 'v6-family-dashboard', {
    path: 'dashboard',
    session: tutor.session,
    waitFor: ['לוח ניהול', 'ממתינות לאישור', `שיעור עם נועה כהן · דרך ${FAMILY_PARENT_NAME}`],
  });
  // Captured while the bookings request is still paused, then released.
  const bookingsHeld = new Promise((resolve) => (onHeld = resolve));
  try {
    await shoot(cdp, 'states-loading', {
      path: 'my-bookings',
      session: waiting.session,
      waitFor: [],
      before: async () => {
        // Race handlers absorb the aborted timer's rejection.
        const timer = new AbortController();
        const timeout = sleep(20000, false, { signal: AbortSignal.any([signal, timer.signal]) });
        const held = await Promise.race([bookingsHeld.then(() => true), timeout]).finally(() => timer.abort());
        if (!held) throw new Error('my-bookings never requested its bookings');
        if (!(await cdp.eval(`!!document.querySelector('[role="progressbar"]')`))) {
          throw new Error('my-bookings shows no loading indicator');
        }
      },
    });
  } finally {
    onHeld = () => {};
    await releaseHeld(cdp);
  }
  }
} catch (error) {
  if (!process.exitCode) reportFailure(signal.aborted ? signal.reason : error);
} finally {
  await cleanup();
}
