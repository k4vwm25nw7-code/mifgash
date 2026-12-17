// Removes a retired GitHub Pages host from the Supabase auth redirect allow-list.
// Leaves the Pages origin, localhost and the app scheme. Does not print the
// config. Not run by deploy: applying it changes live auth settings.
//
// Usage: node scripts/auth-redirect-allowlist.mjs

const REF = process.env.SUPABASE_PROJECT_REF ?? 'splafkvueovbfavyllfd';
const AUTH_CONFIG = `https://api.supabase.com/v1/projects/${REF}/config/auth`;
const RETIRED = 'https://k4vwm25nw7-code.github.io/yedalio/**';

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
if (!urls.includes(RETIRED)) {
  console.log('allow-list already has no retired host');
  process.exit(0);
}
const next = urls.filter((url) => url !== RETIRED);
if (!next.includes('https://mifgash-il.pages.dev/**') || !next.includes('mifgash://**')) {
  throw new Error('refusing to drop the Pages origin or the app scheme');
}
await authConfig('PATCH', { uri_allow_list: next.join(',') });
console.log(`allow-list updated (${next.length} urls)`);
