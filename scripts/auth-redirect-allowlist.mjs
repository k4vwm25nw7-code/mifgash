// Keeps the Supabase auth redirect allow-list pointed at both Pages hosts.
// Adds https://comen-il.pages.dev/** (and the exact origin when the old exact
// origin is listed). Leaves the old Pages origin, localhost, the app scheme
// and site_url. Drops only the retired GitHub Pages host.
// Does not print the config. Not run by deploy: applying it changes live auth.
//
// Usage: node scripts/auth-redirect-allowlist.mjs

const REF = process.env.SUPABASE_PROJECT_REF ?? 'splafkvueovbfavyllfd';
const AUTH_CONFIG = `https://api.supabase.com/v1/projects/${REF}/config/auth`;
const RETIRED = 'https://k4vwm25nw7-code.github.io/yedalio/**';
const LEGACY_PAGES = 'https://mifgash-il.pages.dev/**';
const CURRENT_PAGES = 'https://comen-il.pages.dev/**';
const LEGACY_SITE = 'https://mifgash-il.pages.dev';
const CURRENT_SITE = 'https://comen-il.pages.dev';
const APP_SCHEME = 'mifgash://**';

function redact(value) {
  return String(value ?? '').replace(/[0-9]{6,}/g, '[redacted]');
}

async function authConfig(method, body) {
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw new Error('SUPABASE_ACCESS_TOKEN is not set');
  const response = await fetch(AUTH_CONFIG, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`auth config ${method} failed (HTTP ${response.status}): ${redact(text).slice(0, 180)}`);
  }
  return JSON.parse(text);
}

const current = await authConfig('GET');
const urls = String(current.uri_allow_list ?? '')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean);
const next = urls.filter((url) => url !== RETIRED);
if (!next.includes(CURRENT_PAGES)) next.push(CURRENT_PAGES);
if (urls.includes(LEGACY_SITE) && !next.includes(CURRENT_SITE)) next.push(CURRENT_SITE);
if (String(current.site_url ?? '').replace(/\/$/, '') === LEGACY_SITE && !next.includes(CURRENT_SITE)) {
  next.push(CURRENT_SITE);
}
if (!next.includes(LEGACY_PAGES) || !next.includes(APP_SCHEME)) {
  throw new Error('refusing to drop a Pages origin or the app scheme');
}
if (next.join(',') === urls.join(',')) {
  console.log('allow-list already includes both Pages origins');
  process.exit(0);
}
await authConfig('PATCH', { uri_allow_list: next.join(',') });
console.log(`allow-list updated (${next.length} urls)`);
