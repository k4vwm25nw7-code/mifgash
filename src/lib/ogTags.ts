// Link preview (Open Graph) tags for the web shell and the Cloudflare Pages Function
// in functions/t.ts, which rewrites them for shared pro profile links.
// Import-free so `node --test` and the Pages Function bundle can load it.

export const SITE_URL = 'https://mifgash-il.pages.dev/';
export const DEFAULT_OG_IMAGE = `${SITE_URL}og-leenk.png`;
export const DEFAULT_OG_TITLE = 'Leenk – לינק למורים פרטיים';
export const DEFAULT_OG_DESCRIPTION =
  'Leenk (לינק) מחברת תלמידים והורים למורים פרטיים בכל הארץ: מחפשים לפי מקצוע, יישוב ומחיר, ושולחים בקשה לשיעור בכמה הקשות.';
export const DEFAULT_OG_IMAGE_ALT = 'Leenk – מורים פרטיים בישראל';
export const PROFILE_CTA = 'קביעת שיעור בקליק ב-Leenk';

// Only these columns are read for a preview: public display fields, never contact details.
export const OG_TUTOR_SELECT =
  'display_name,subjects,online,in_person,photo_url,status,is_test,base_locality:localities(name_he)';

export type OgTutorRow = {
  display_name?: unknown;
  subjects?: unknown;
  online?: unknown;
  in_person?: unknown;
  photo_url?: unknown;
  status?: unknown;
  is_test?: unknown;
  base_locality?: unknown;
};

export type OgTags = {
  title: string;
  description: string;
  image: string;
  // True when the image is the 1200x630 default (its size tags stay valid).
  defaultImage: boolean;
  url: string;
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Trims, collapses whitespace and drops control characters; caps the length.
function clean(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const text = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function defaultOgTags(url: string = SITE_URL): OgTags {
  return {
    title: DEFAULT_OG_TITLE,
    description: DEFAULT_OG_DESCRIPTION,
    image: DEFAULT_OG_IMAGE,
    defaultImage: true,
    url,
  };
}

// A tutor's own public avatar in the project's avatars bucket, else null.
export function safeAvatarUrl(value: unknown, supabaseUrl: string): string | null {
  if (typeof value !== 'string') return null;
  const prefix = `${supabaseUrl}/storage/v1/object/public/avatars/`;
  if (!value.startsWith(prefix) || !prefix.startsWith('https://')) return null;
  const rest = value.slice(prefix.length);
  return /^[0-9a-f-]{36}\/avatar\.jpg(\?v=[0-9a-z]+)?$/.test(rest) ? value : null;
}

// Tags for an approved, non-test pro; the defaults (with the page url) for anything else.
export function tutorOgTags(row: OgTutorRow | null | undefined, url: string, supabaseUrl: string): OgTags {
  if (!row || row.status !== 'approved' || row.is_test !== false) return defaultOgTags(url);
  const name = clean(row.display_name, 80);
  if (!name) return defaultOgTags(url);
  const subjects = Array.isArray(row.subjects)
    ? row.subjects.map((s) => clean(s, 40)).filter(Boolean).slice(0, 4)
    : [];
  const locality =
    row.in_person === true && row.base_locality && typeof row.base_locality === 'object'
      ? clean((row.base_locality as { name_he?: unknown }).name_he, 40)
      : '';
  const online = row.online === true ? 'אונליין' : '';
  const place = locality && online ? `${locality} ו${online}` : locality || online;
  const description = [subjects.join(', '), place, PROFILE_CTA].filter(Boolean).join(' · ');
  const avatar = safeAvatarUrl(row.photo_url, supabaseUrl);
  return {
    title: `${name} · Leenk`,
    description,
    image: avatar ?? DEFAULT_OG_IMAGE,
    defaultImage: !avatar,
    url,
  };
}

// The tags the Pages Function writes, keyed by the selector of the tag each replaces;
// null removes the tag (the default image size does not fit an avatar).
export function ogReplacements(tags: OgTags): Record<string, string | null> {
  const meta = (attr: 'property' | 'name', key: string, value: string) =>
    `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`;
  const imageAlt = tags.defaultImage ? DEFAULT_OG_IMAGE_ALT : tags.title;
  return {
    title: `<title>${escapeHtml(tags.title)}</title>`,
    'meta[name="description"]': meta('name', 'description', tags.description),
    'meta[property="og:title"]': meta('property', 'og:title', tags.title),
    'meta[property="og:description"]': meta('property', 'og:description', tags.description),
    'meta[property="og:url"]': meta('property', 'og:url', tags.url),
    'meta[property="og:image"]': meta('property', 'og:image', tags.image),
    'meta[property="og:image:width"]': tags.defaultImage ? meta('property', 'og:image:width', '1200') : null,
    'meta[property="og:image:height"]': tags.defaultImage ? meta('property', 'og:image:height', '630') : null,
    'meta[property="og:image:alt"]': meta('property', 'og:image:alt', imageAlt),
    'meta[name="twitter:card"]': meta('name', 'twitter:card', tags.defaultImage ? 'summary_large_image' : 'summary'),
    'meta[name="twitter:title"]': meta('name', 'twitter:title', tags.title),
    'meta[name="twitter:description"]': meta('name', 'twitter:description', tags.description),
    'meta[name="twitter:image"]': meta('name', 'twitter:image', tags.image),
    'meta[name="twitter:image:alt"]': meta('name', 'twitter:image:alt', imageAlt),
  };
}

export type OgFetch = (input: string, init: { headers: Record<string, string>; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  json: () => Promise<unknown>;
}>;

// Reads one tutor through the public REST API (RLS shows approved, listable, non-test
// rows to anon) and builds its tags. Any failure falls back to the defaults.
export async function loadTutorOgTags(
  uuid: string | null,
  url: string,
  config: { supabaseUrl: string; anonKey: string; fetch: OgFetch; signal?: AbortSignal },
): Promise<OgTags> {
  if (!uuid) return defaultOgTags(url);
  try {
    const query = `${config.supabaseUrl}/rest/v1/tutors?select=${encodeURIComponent(OG_TUTOR_SELECT)}&id=eq.${encodeURIComponent(uuid)}&status=eq.approved&is_test=eq.false&limit=1`;
    const res = await config.fetch(query, {
      headers: { apikey: config.anonKey, Accept: 'application/json' },
      signal: config.signal,
    });
    if (!res.ok) return defaultOgTags(url);
    const rows = await res.json();
    const row = Array.isArray(rows) && rows[0] && typeof rows[0] === 'object' ? (rows[0] as OgTutorRow) : null;
    return tutorOgTags(row, url, config.supabaseUrl);
  } catch {
    return defaultOgTags(url);
  }
}
