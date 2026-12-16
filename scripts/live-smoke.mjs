#!/usr/bin/env node
/**
 * Live smoke checks: Cloudflare Pages bundle, anon tutors visibility (demo + known real), blocked tables.
 * Uses only the public anon key from src/lib/config.ts (no secrets).
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG_PATH = join(ROOT, 'src/lib/config.ts');

/** Outbox-style tables that must never return rows to anon (valid select for each table). */
export const ANON_BLOCKED_TABLES = [
  { table: 'bookings', select: 'id' },
  { table: 'tutor_booking_emails', select: 'booking_id' },
  { table: 'family_booking_emails', select: 'booking_id' },
  { table: 'contact_messages', select: 'id' },
];

const LIVE_APP_PATH = '/';

/** @param {string} source */
export function readPublicConfig(source) {
  const urlMatch = source.match(/export const SUPABASE_URL = '([^']+)'/);
  const keyMatch = source.match(/export const SUPABASE_ANON_KEY =\s*\n?\s*'([^']+)'/);
  const webMatch = source.match(/export const PUBLIC_WEB_URL = '([^']+)'/);
  if (!urlMatch || !keyMatch || !webMatch) {
    throw new Error('Could not parse public config from src/lib/config.ts');
  }
  return {
    supabaseUrl: urlMatch[1],
    supabaseAnonKey: keyMatch[1],
    publicWebUrl: webMatch[1],
  };
}

/** @param {{ publicWebUrl: string }} config */
export function liveAppUrl(config) {
  const base = config.publicWebUrl.replace(/\/$/, '');
  return `${base}${LIVE_APP_PATH}`;
}

/**
 * @param {string} html
 * @param {string} pageUrl
 * @returns {string | null} absolute script URL
 */
export function findMainScriptSrc(html, pageUrl) {
  const scripts = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)];
  const js = scripts
    .map((m) => m[1])
    .filter((src) => /\.m?js(?:\?|$)/i.test(src) && !/^https?:\/\/www\.googletagmanager\.com/i.test(src));
  if (js.length === 0) return null;
  const pick = js.find((s) => /entry|index|main|bundle/i.test(s)) ?? js[js.length - 1];
  return new URL(pick, pageUrl).href;
}

/** @param {number | string} status */
export function checkLivePageStatus(status) {
  const code = typeof status === 'number' ? status : Number(status);
  if (code !== 200) {
    return { ok: false, error: `live page HTTP ${status}, expected 200` };
  }
  return { ok: true };
}

/** @param {string | null} scriptSrc */
export function checkBundleReference(scriptSrc) {
  if (!scriptSrc) {
    return { ok: false, error: 'live page HTML has no JS bundle script src' };
  }
  return { ok: true, scriptSrc };
}

/** Real approved profiles that are expected to be public next to the demo tutors. */
export const KNOWN_REAL_TUTOR_IDS = ['502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa'];

/**
 * Approved tutors visible to anon must be demo seed tutors or known real profiles
 * (no test tutors leak).
 * @param {Array<{ id?: string; is_demo?: boolean }> | null} rows
 */
export function checkApprovedTutorsAreDemoOnly(rows) {
  if (!Array.isArray(rows)) {
    return { ok: false, error: 'tutors response is not a JSON array' };
  }
  if (rows.length < 1) {
    return { ok: false, error: 'expected at least one approved demo tutor, got 0 rows' };
  }
  for (const row of rows) {
    if (row.is_demo !== true && !KNOWN_REAL_TUTOR_IDS.includes(row.id ?? '')) {
      return {
        ok: false,
        error: `non-demo approved tutor visible to anon: ${row.id ?? '(no id)'}`,
      };
    }
  }
  return { ok: true, count: rows.length };
}

/**
 * @param {number} status
 * @param {string} bodyText
 */
export function checkAnonTableBlocked(status, bodyText) {
  if (status === 401 || status === 403) {
    return { ok: true };
  }
  if (status === 200 || status === 206) {
    let parsed;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      return { ok: false, error: `HTTP ${status} but body is not JSON` };
    }
    if (Array.isArray(parsed) && parsed.length === 0) {
      return { ok: true };
    }
    return {
      ok: false,
      error: `HTTP ${status} returned ${Array.isArray(parsed) ? parsed.length : 'non-array'} row(s)`,
    };
  }
  return { ok: false, error: `unexpected HTTP ${status}` };
}

/** @param {string} url */
export async function fetchText(url, init = {}) {
  const res = await fetch(url, init);
  const text = await res.text();
  return { status: res.status, text };
}

export function loadConfigFromRepo() {
  return readPublicConfig(readFileSync(CONFIG_PATH, 'utf8'));
}

/**
 * @param {typeof loadConfigFromRepo extends () => infer R ? R : never} config
 * @param {{ fetchImpl?: typeof fetch }} [opts]
 */
export async function runLiveSmoke(config, opts = {}) {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const pageUrl = liveAppUrl(config);
  const errors = [];

  const pageRes = await fetchImpl(pageUrl);
  const pageHtml = await pageRes.text();
  const pageCheck = checkLivePageStatus(pageRes.status);
  if (!pageCheck.ok) errors.push(pageCheck.error);

  const ref = checkBundleReference(findMainScriptSrc(pageHtml, pageUrl));
  if (!ref.ok) {
    errors.push(ref.error);
  } else {
    const bundleRes = await fetchImpl(ref.scriptSrc);
    if (bundleRes.status !== 200) {
      errors.push(`JS bundle HTTP ${bundleRes.status}, expected 200 (${ref.scriptSrc})`);
    }
  }

  const headers = {
    apikey: config.supabaseAnonKey,
    Authorization: `Bearer ${config.supabaseAnonKey}`,
  };

  const tutorsUrl = `${config.supabaseUrl}/rest/v1/tutors?select=id,is_demo&status=eq.approved`;
  const tutorsRes = await fetchImpl(tutorsUrl, { headers });
  if (tutorsRes.status !== 200) {
    errors.push(`tutors REST HTTP ${tutorsRes.status}, expected 200`);
  } else {
    let rows;
    try {
      rows = JSON.parse(await tutorsRes.text());
    } catch {
      errors.push('tutors REST body is not JSON');
    }
    if (rows !== undefined) {
      const tutorCheck = checkApprovedTutorsAreDemoOnly(rows);
      if (!tutorCheck.ok) errors.push(tutorCheck.error);
    }
  }

  for (const { table, select } of ANON_BLOCKED_TABLES) {
    const url = `${config.supabaseUrl}/rest/v1/${table}?select=${select}&limit=1`;
    const res = await fetchImpl(url, { headers });
    const body = await res.text();
    const blocked = checkAnonTableBlocked(res.status, body);
    if (!blocked.ok) {
      errors.push(`${table}: ${blocked.error}`);
    }
  }

  return { ok: errors.length === 0, errors, pageUrl };
}

async function main() {
  const config = loadConfigFromRepo();
  const result = await runLiveSmoke(config);
  if (result.ok) {
    console.log(`live-smoke ok (${result.pageUrl})`);
    return;
  }
  console.error('live-smoke failed:');
  for (const e of result.errors) console.error(`  - ${e}`);
  process.exit(1);
}

const isMain =
  process.argv[1] != null && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}