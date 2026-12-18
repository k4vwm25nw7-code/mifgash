// Single source of truth for domain constants and pure rules.
// Keep this file import-free so `node --test` can load it with type stripping.

export const REGIONS = [
  'צפון',
  'חיפה',
  'מרכז',
  'תל אביב',
  'ירושלים',
  'דרום',
  'יהודה ושומרון',
  'אונליין',
] as const;

export const LEVELS = ['יסודי', 'חטיבת ביניים', 'תיכון', 'בגרויות', 'פסיכומטרי', 'השכלה גבוהה'] as const;

export const SUBJECTS = [
  'מתמטיקה',
  'אנגלית',
  'לשון',
  'פיזיקה',
  'כימיה',
  'ביולוגיה',
  'היסטוריה',
  'תנ"ך',
  'מדעי המחשב',
  'אזרחות',
  'ספרות',
  'ערבית',
  'פסיכומטרי כמותי',
  'פסיכומטרי מילולי',
  'אמירנט',
] as const;

// Music is a second domain. A tutor may list subjects from both.
export const MUSIC_LEVELS = ['מתחילים', 'מתקדמים', 'מקצוענים'] as const;

// Level renames of migration 0055, applied by position in one pass so a value
// is never mapped twice: ממשיכים -> מתקדמים, then the old מתקדמים -> מקצוענים.
export const LEGACY_LEVEL_RENAMES: Readonly<Record<string, string>> = {
  ממשיכים: 'מתקדמים',
  מתקדמים: 'מקצוענים',
};

export function renameLegacyLevels(levels: readonly string[]): string[] {
  return levels.map((l) => LEGACY_LEVEL_RENAMES[l] ?? l);
}

export const MUSIC_SUBJECTS = [
  'גיטרה',
  'פסנתר',
  'שירה',
  'תופים',
  'כינור',
  'גיטרה בס',
  'יוקולילי',
  'סקסופון',
  'חליל',
  'תאוריה מוזיקלית',
] as const;

// Fitness is a third domain (training and sports). Its levels are who the
// training is for; מתחילים, מתקדמים and מקצוענים are shared with music. Subjects are
// shown under these group headers, in this order. The old subject פילאטיס
// was renamed to פילאטיס מזרן (migration 0054).
export const FITNESS_SUBJECT_GROUPS: readonly { label: string; subjects: readonly string[] }[] = [
  {
    label: 'כושר',
    subjects: ['אימון כוח', 'אימון פונקציונלי', 'ירידה במשקל', 'קליסטניקס', 'קרוספיט', 'שיקום אחרי פציעה'],
  },
  { label: 'גוף ונפש', subjects: ['יוגה', 'פילאטיס מזרן', 'פילאטיס מכשירים'] },
  { label: 'סיבולת', subjects: ['ריצה', 'שחייה', 'אופניים', 'טריאתלון'] },
  { label: 'מחבט וכדור', subjects: ['טניס', 'פאדל', 'פיקלבול', 'כדורסל', 'כדורגל'] },
  { label: 'טיפוס ואקסטרים', subjects: ['טיפוס/בולדרינג', 'גלישת גלים', 'סקייטבורד'] },
  { label: 'לחימה', subjects: ['אגרוף', 'קיקבוקס', 'קרב מגע', "ג'יו-ג'יטסו ברזילאי"] },
];

export const FITNESS_SUBJECTS: readonly string[] = FITNESS_SUBJECT_GROUPS.flatMap((g) => g.subjects);

export const FITNESS_LEVELS = ['מתחילים', 'מתקדמים', 'מקצוענים', 'גיל הזהב', 'אחרי לידה'] as const;

// Shown first when no domain is chosen; the rest wait behind "הצגת הכול".
export const POPULAR_SUBJECTS = [
  'מתמטיקה',
  'אנגלית',
  'לשון',
  'פיזיקה',
  'מדעי המחשב',
  'גיטרה',
  'פסנתר',
  'שירה',
] as const satisfies readonly ((typeof SUBJECTS)[number] | (typeof MUSIC_SUBJECTS)[number])[];

// Bagrut unit levels per academic subject, as offered by the Ministry of Education (checked Dec 2026):
// pop.education.gov.il / meyda.education.gov.il curriculum and exam pages per subject, e.g. the English
// 3/4/5-point handbooks (meyda .../english/Chativa-Elyona/Bagrut/updates/3pointsbooklet2025.pdf) and
// meyda .../CSIT/CS_new_Matriculations.pdf (CS 3 or 5). Uncertain tracks are left out (conservative).
export const BAGRUT_UNITS: Readonly<Record<(typeof SUBJECTS)[number], readonly number[]>> = {
  מתמטיקה: [3, 4, 5],
  אנגלית: [3, 4, 5],
  לשון: [2],
  ספרות: [2, 5],
  היסטוריה: [2, 5],
  'תנ"ך': [2, 5],
  אזרחות: [2, 5],
  פיזיקה: [5],
  כימיה: [5],
  ביולוגיה: [5],
  'מדעי המחשב': [3, 5],
  ערבית: [5],
  'פסיכומטרי כמותי': [],
  'פסיכומטרי מילולי': [],
  אמירנט: [],
};

const BAGRUT_LEVEL = 'בגרויות';

export function bagrutUnitOptions(subject: string): number[] {
  if (!inList(SUBJECTS, subject)) return [];
  return [...BAGRUT_UNITS[subject as (typeof SUBJECTS)[number]]];
}

/** Subjects with two or more bagrut unit choices (UI and optional storage). */
export function bagrutSubjectsWithUnitChoice(subjects: readonly string[]): string[] {
  return subjects.filter((s) => bagrutUnitOptions(s).length > 1);
}

export function bagrutUnitToken(subject: string, units: number): string {
  return `${subject}:${units}`;
}

export function parseBagrutUnitToken(token: string): { subject: string; units: number } | null {
  const i = token.lastIndexOf(':');
  if (i <= 0) return null;
  const subject = token.slice(0, i);
  const units = Number(token.slice(i + 1));
  if (!Number.isInteger(units)) return null;
  if (!bagrutUnitOptions(subject).includes(units)) return null;
  return { subject, units };
}

export function pruneBagrutUnits(
  units: readonly string[] | undefined,
  subjects: readonly string[],
  levels: readonly string[],
): string[] | undefined {
  if (!units?.length) return undefined;
  if (!levels.includes(BAGRUT_LEVEL)) return undefined;
  const subjectSet = new Set(subjects);
  const next = units.filter((t) => {
    const p = parseBagrutUnitToken(t);
    return p && subjectSet.has(p.subject);
  });
  return next.length > 0 ? next : undefined;
}

export function toggleBagrutUnit(units: readonly string[] | undefined, token: string): string[] | undefined {
  const next = units?.includes(token) ? units.filter((t) => t !== token) : [...(units ?? []), token];
  return next.length > 0 ? next : undefined;
}

/** "4–5 יח׳" or "3, 5 יח׳" for a sorted list of unit numbers. */
export function formatBagrutUnitsRange(unitLevels: readonly number[]): string {
  if (unitLevels.length === 0) return '';
  const sorted = [...unitLevels].sort((a, b) => a - b);
  const parts: string[] = [];
  let runStart = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i <= sorted.length; i++) {
    const cur = sorted[i];
    if (cur === prev + 1) {
      prev = cur;
      continue;
    }
    parts.push(runStart === prev ? String(runStart) : `${runStart}–${prev}`);
    runStart = cur;
    prev = cur;
  }
  return `${parts.join(', ')} יח׳`;
}

export function bagrutUnitsForSubject(units: readonly string[], subject: string): number[] {
  return units
    .map((t) => parseBagrutUnitToken(t))
    .filter((p): p is { subject: string; units: number } => p !== null && p.subject === subject)
    .map((p) => p.units)
    .sort((a, b) => a - b);
}

export function formatTutorSubjectLine(subject: string, units: readonly string[]): string {
  const nums = bagrutUnitsForSubject(units, subject);
  if (nums.length === 0) return subject;
  return `${subject} · ${formatBagrutUnitsRange(nums)}`;
}

// Filtered subjects lead the line; the rest keep their stored order.
export function preferSubjects(subjects: readonly string[], preferred: readonly string[] | undefined): string[] {
  if (!preferred?.length) return [...subjects];
  const rank = new Map(preferred.map((s, i) => [s, i]));
  return subjects
    .map((s, i) => ({ s, i, p: rank.has(s) ? (rank.get(s) as number) : preferred.length + i }))
    .sort((a, b) => a.p - b.p || a.i - b.i)
    .map((row) => row.s);
}

export function tutorSubjectsDisplayLine(
  tutor: Pick<Tutor, 'subjects' | 'bagrut_units'>,
  preferred?: readonly string[],
): string {
  return preferSubjects(tutor.subjects, preferred)
    .map((s) => formatTutorSubjectLine(s, tutor.bagrut_units))
    .join(' · ');
}

// A hyphenated Hebrew place ("תל אביב - יפו") stays in order. The ASCII hyphen
// is a European separator, so bidi can swap the two sides; an RTL isolate and
// an en dash keep the written order.
export function bidiPlaceName(name: string): string {
  if (!/[-–—]/.test(name)) return name;
  const glued = name.replace(/\s*-\s*/g, '\u00A0\u2013\u00A0');
  return `\u2067${glued}\u2069`;
}

// Lines the pro never filled in ("מאמנים כבר ___ שנים") stay off the public profile.
export function publicBio(bio: string | null | undefined): string {
  if (!bio) return '';
  return bio
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/_{2,}/.test(line))
    .join('\n');
}

// Two services stored under one name stay distinct on screen. The stored name is unchanged.
export function serviceDisplayName(
  type: { name: string; minutes: number; price_ils: number },
  siblings: readonly { name: string; minutes: number; price_ils: number }[],
): string {
  const sameName = siblings.filter((t) => t.name.trim() === type.name.trim());
  if (sameName.length < 2) return type.name;
  const sameSpan = sameName.filter((t) => t.minutes === type.minutes);
  if (sameSpan.length < 2) return `${type.name} · ${type.minutes} דק׳`;
  return `${type.name} · ${formatPrice(type.price_ils)}`;
}

export function bagrutUnitFilterChipLabel(token: string): string | null {
  const p = parseBagrutUnitToken(token);
  if (!p) return null;
  return `${p.subject} ${p.units} יח׳`;
}

export const DOMAINS = {
  academic: 'לימודים',
  music: 'מוזיקה',
  fitness: 'ספורט',
} as const;

export type Domain = keyof typeof DOMAINS;

export const DOMAIN_KEYS = Object.keys(DOMAINS) as Domain[];

// The domain named by a `?c=` link parameter, or undefined.
export function parseDomain(value: string | string[] | undefined): Domain | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return DOMAIN_KEYS.find((d) => d === v);
}

// True when the value is one of the list's items (typed lists accept any string).
export function inList(list: readonly string[], value: string | undefined): boolean {
  return value !== undefined && list.some((item) => item === value);
}

// A tutor stores one subjects list and one levels list spanning every domain.
// These read or replace only one group's values and keep the others in place.
export function valuesIn(all: readonly string[], group: readonly string[]): string[] {
  return all.filter((v) => inList(group, v));
}

export function replaceGroup(all: readonly string[], group: readonly string[], next: readonly string[]): string[] {
  return [...all.filter((v) => !inList(group, v)), ...next];
}

const DOMAIN_SUBJECTS: Record<Domain, readonly string[]> = {
  academic: SUBJECTS,
  music: MUSIC_SUBJECTS,
  fitness: FITNESS_SUBJECTS,
};

const DOMAIN_LEVELS: Record<Domain, readonly string[]> = {
  academic: LEVELS,
  music: MUSIC_LEVELS,
  fitness: FITNESS_LEVELS,
};

export function subjectsOf(domain: Domain): readonly string[] {
  return DOMAIN_SUBJECTS[domain];
}

export function levelsOf(domain: Domain): readonly string[] {
  return DOMAIN_LEVELS[domain];
}

// In DOMAINS order (academic, music, fitness), the domains the subjects belong to.
export function tutorDomains(subjects: readonly string[]): Domain[] {
  return DOMAIN_KEYS.filter((d) => subjects.some((s) => inList(DOMAIN_SUBJECTS[d], s)));
}

// A level may belong to two domains (מתחילים: music and fitness).
function levelDomains(level: string): Domain[] {
  return DOMAIN_KEYS.filter((d) => inList(DOMAIN_LEVELS[d], level));
}

const MISSING_LEVEL: Record<Domain, string> = {
  academic: 'יש לבחור לפחות שלב אחד',
  music: 'יש לבחור לפחות רמת נגינה אחת',
  fitness: 'יש לבחור לפחות קהל יעד אחד לאימונים',
};

const LEVEL_WITHOUT_SUBJECT: Record<Domain, string> = {
  academic: 'נבחר שלב בלי מקצוע',
  music: 'נבחרה רמת נגינה בלי כלי נגינה',
  fitness: 'נבחר קהל יעד בלי תחום אימון',
};

// Hebrew error, or null when every selected subject has a level of its domain
// and every selected level has a subject of one of its domains.
export function subjectLevelError(subjects: readonly string[], levels: readonly string[]): string | null {
  if (subjects.length === 0) return 'יש לבחור לפחות מקצוע אחד';
  if (subjects.some((s) => !DOMAIN_KEYS.some((d) => inList(DOMAIN_SUBJECTS[d], s)))) return 'יש מקצוע שאינו ברשימה';
  if (levels.some((l) => levelDomains(l).length === 0)) return 'יש שלב שאינו ברשימה';
  const domains = tutorDomains(subjects);
  for (const d of domains) {
    if (!levels.some((l) => inList(DOMAIN_LEVELS[d], l))) return MISSING_LEVEL[d];
  }
  for (const l of levels) {
    const own = levelDomains(l);
    if (!own.some((d) => domains.includes(d))) return LEVEL_WITHOUT_SUBJECT[own[0]];
  }
  return null;
}

// Category templates for the join wizard (become-pro) and per-category wording.
export type DomainTerms = {
  // "מורה", "מורים", "שיעור", "שיעורים"
  pro: string;
  pros: string;
  session: string;
  sessions: string;
  // "תלמיד", "תלמידים" (or מתאמן, מתאמנים)
  client: string;
  clients: string;
};

export type ServiceDraft = { name: string; minutes: number; price_ils: number };
export type HoursPreset = { key: string; label: string; rules: { weekday: number; start_min: number; end_min: number }[] };

export type CategoryTemplate = {
  terms: DomainTerms;
  // Hint under the category tile in the wizard.
  hint: string;
  services: readonly ServiceDraft[];
  hours: readonly HoursPreset[];
};

const SUNDAY_TO_THURSDAY = [0, 1, 2, 3, 4];

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

function weekdayRange(start: string, end: string): HoursPreset['rules'] {
  return SUNDAY_TO_THURSDAY.map((weekday) => ({ weekday, start_min: toMin(start), end_min: toMin(end) }));
}

// "06:00–10:00" in an LTR isolate like formatTimeRange, so bidi never moves
// the clock times around the Hebrew day names.
const clock = (start: string, end: string) => `\u2066${start}–${end}\u2069`;

const MORNINGS: HoursPreset = {
  key: 'mornings',
  label: `בקרים א׳–ה׳ ${clock('06:00', '10:00')}`,
  rules: weekdayRange('06:00', '10:00'),
};
const AFTERNOONS: HoursPreset = {
  key: 'afternoons',
  label: `אחר הצהריים א׳–ה׳ ${clock('14:00', '17:00')}`,
  rules: weekdayRange('14:00', '17:00'),
};
const EVENINGS: HoursPreset = {
  key: 'evenings',
  label: `ערבים א׳–ה׳ ${clock('17:00', '21:00')}`,
  rules: weekdayRange('17:00', '21:00'),
};
// Friday until before Shabbat, Saturday only after it ends.
const WEEKEND: HoursPreset = {
  key: 'weekend',
  label: `סופ״ש ו׳ ${clock('08:00', '14:00')}, ש׳ ${clock('19:00', '22:00')}`,
  rules: [
    { weekday: 5, start_min: toMin('08:00'), end_min: toMin('14:00') },
    { weekday: 6, start_min: toMin('19:00'), end_min: toMin('22:00') },
  ],
};

export const CATEGORY_TEMPLATES: Record<Domain, CategoryTemplate> = {
  academic: {
    terms: { pro: 'מורה', pros: 'מורים', session: 'שיעור', sessions: 'שיעורים', client: 'תלמיד', clients: 'תלמידים' },
    hint: 'מקצועות, בגרויות ופסיכומטרי',
    services: [
      { name: 'שיעור פרטי', minutes: 60, price_ils: 150 },
      { name: 'שיעור כפול', minutes: 90, price_ils: 220 },
    ],
    hours: [AFTERNOONS, EVENINGS],
  },
  music: {
    terms: { pro: 'מורה', pros: 'מורים', session: 'שיעור', sessions: 'שיעורים', client: 'תלמיד', clients: 'תלמידים' },
    hint: 'כלי נגינה, שירה ותאוריה',
    services: [
      { name: 'שיעור נגינה', minutes: 45, price_ils: 140 },
      { name: 'שיעור נגינה ארוך', minutes: 60, price_ils: 180 },
    ],
    hours: [AFTERNOONS, EVENINGS],
  },
  fitness: {
    terms: { pro: 'מאמן', pros: 'מאמנים', session: 'אימון', sessions: 'אימונים', client: 'מתאמן', clients: 'מתאמנים' },
    hint: 'אימונים אישיים',
    services: [
      { name: 'אימון אישי', minutes: 60, price_ils: 180 },
      { name: 'אימון זוגי', minutes: 60, price_ils: 250 },
      { name: 'שיחת היכרות', minutes: 30, price_ils: 50 },
    ],
    hours: [MORNINGS, EVENINGS, WEEKEND],
  },
};

const DEFAULT_TERMS = CATEGORY_TEMPLATES.academic.terms;

// The wording for one category, or the default (מורה, שיעור) when none is chosen.
export function domainTerms(domain: Domain | undefined): DomainTerms {
  return domain ? CATEGORY_TEMPLATES[domain].terms : DEFAULT_TERMS;
}

// People in search. No category yet stays profession-neutral; a chosen category keeps its own word.
export function browseRole(domain: Domain | null | undefined): { pro: string; pros: string } {
  if (!domain) return { pro: 'בעל מקצוע', pros: 'בעלי מקצוע' };
  const { pro, pros } = domainTerms(domain);
  return { pro, pros };
}

// The add/edit label for a service. Sport says אימון; every other category says שיעור.
export function serviceFormTitle(domain: Domain | null | undefined, editing: boolean): string {
  const noun = domain === 'fitness' ? 'סוג אימון' : 'סוג שיעור';
  return `${editing ? 'עריכת' : 'הוספת'} ${noun}`;
}

// A tutor's wording: their category's when all their subjects are in one category.
export function tutorTerms(subjects: readonly string[]): DomainTerms {
  const domains = tutorDomains(subjects);
  return domainTerms(domains.length === 1 ? domains[0] : undefined);
}

function singleDomain(subjects: readonly string[] | null | undefined): Domain | null {
  if (!subjects || subjects.length === 0) return null;
  const domains = tutorDomains(subjects);
  return domains.length === 1 ? domains[0] : null;
}

// "המורה" or "המאמן". Mixed or unknown categories stay "בעל המקצוע".
export function proDefinite(subjects: readonly string[] | null | undefined): string {
  const domain = singleDomain(subjects);
  if (!domain) return 'בעל המקצוע';
  return `ה${domainTerms(domain).pro}`;
}

// "למורה" or "למאמן". Mixed or unknown categories stay "לבעל המקצוע".
export function proDative(subjects: readonly string[] | null | undefined): string {
  const domain = singleDomain(subjects);
  if (!domain) return 'לבעל המקצוע';
  return `ל${domainTerms(domain).pro}`;
}

export function bookingRequestSent(subjects: readonly string[] | null | undefined): string {
  return `ההזמנה נשלחה וממתינה לאישור ${proDefinite(subjects)}.`;
}

export function bookingConfirmedLine(subjects: readonly string[] | null | undefined): string {
  const domain = singleDomain(subjects);
  const session = domain ? domainTerms(domain).session : 'מפגש';
  return `ה${session} נקבע! כל הפרטים בעמוד השיעורים.`;
}

export function bookingNoteLabel(subjects: readonly string[] | null | undefined): string {
  return `הודעה ${proDative(subjects)} (לא חובה)`;
}

export function bookingAwaitingApproval(subjects: readonly string[] | null | undefined): string {
  return `אי אפשר להזמין עדיין: הפרופיל של ${proDefinite(subjects)} ממתין לאישור.`;
}

export function bookingSentForApproval(subjects: readonly string[] | null | undefined): string {
  return `הבקשה נשלחת ${proDative(subjects)} לאישור.`;
}

export function bookingWillConfirm(subjects: readonly string[] | null | undefined): string {
  const domain = singleDomain(subjects);
  const session = domain ? domainTerms(domain).session : 'מפגש';
  return `ה${session} ייקבע מיד.`;
}

// After the profile is sent for approval. A phone-only account is not told
// that an email was sent; the update follows the channels they turned on.
export function approvalUpdateMessage(hasEmail: boolean): string {
  const how = hasEmail
    ? 'נעדכן אותך ב-SMS, בוואטסאפ או במייל, לפי מה שהפעלת'
    : 'נעדכן אותך ב-SMS או בוואטסאפ, לפי מה שהפעלת';
  return `הפרופיל נשלח לאישור. אחרי האישור הוא יופיע בחיפוש, ו${how}.`;
}

export function reschedulePendingCopy(subjects: readonly string[] | null | undefined): string {
  return `בקשת ההעברה נשלחה וממתינה לאישור ${proDefinite(subjects)}`;
}

export function paymentLinkTitle(subjects: readonly string[] | null | undefined): string {
  return `לקישור התשלום של ${proDefinite(subjects)}`;
}

// The weekly rules of the chosen presets, without exact duplicates.
export function presetRules(keys: readonly string[], presets: readonly HoursPreset[]): HoursPreset['rules'] {
  const seen = new Set<string>();
  const out: HoursPreset['rules'] = [];
  for (const p of presets) {
    if (!keys.includes(p.key)) continue;
    for (const r of p.rules) {
      const id = `${r.weekday}:${r.start_min}:${r.end_min}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(r);
    }
  }
  return out;
}

// True when two weekly ranges of the same day overlap.
export function rulesOverlap(rules: HoursPreset['rules']): boolean {
  return rules.some((a, i) =>
    rules.some((b, j) => j > i && a.weekday === b.weekday && a.start_min < b.end_min && b.start_min < a.end_min),
  );
}

// "שלום! אפשר לקבוע איתי אימון ב־Leenk: <url>"
export function shareMessage(domain: Domain | undefined, url: string): string {
  const { session } = domainTerms(domain);
  return `שלום! אפשר לראות את הפרופיל שלי ולקבוע ${session} ב־Leenk: ${url}`;
}

// Short line shared with a booking link from a client's card. The link itself
// is passed separately to the share sheet.
export function bookingShareLine(): string {
  return 'שלום! אפשר לראות את הדף שלי ולקבוע מפגש';
}

// Israeli localities (CBS). Pure helpers for distance, coverage preview and search.
export type Locality = {
  id: number;
  name_he: string;
  district: string;
  population: number;
  lat: number;
  lng: number;
};

const EARTH_RADIUS_KM = 6371.0088;

export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.asin(Math.sqrt(a));
}

// Folding for Hebrew autocomplete: geresh, gershayim, hyphens and קריית/קרית.
export function normalizeHebrewSearch(text: string): string {
  return text
    .trim()
    .replace(/קריי?ת/g, 'קרית')
    .replace(/[\u05F3\u05F4\u0022\u0027״׳]/g, '')
    .replace(/[-\u2013\u2014]/g, ' ')
    .replace(/\s+/g, ' ');
}

function localityPrefixMatch(normalizedName: string, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  if (normalizedName.startsWith(normalizedQuery)) return true;
  return normalizedName.split(' ').some((word) => word.startsWith(normalizedQuery));
}

export function searchLocalities(query: string, all: readonly Locality[], limit = 20): Locality[] {
  const q = normalizeHebrewSearch(query);
  if (!q) return [...all].sort((a, b) => b.population - a.population).slice(0, limit);
  const ranked: { locality: Locality; tier: number }[] = [];
  for (const locality of all) {
    const name = normalizeHebrewSearch(locality.name_he);
    if (localityPrefixMatch(name, q)) ranked.push({ locality, tier: 0 });
    else if (name.includes(q)) ranked.push({ locality, tier: 1 });
  }
  ranked.sort((a, b) => a.tier - b.tier || b.locality.population - a.locality.population);
  return ranked.slice(0, limit).map((r) => r.locality);
}

// Same set as the tutors_coverage_compute trigger: radius + extras − excluded.
export function coveredLocalities(
  base: Locality | null | undefined,
  radiusKm: number | null | undefined,
  all: readonly Locality[],
  extras: readonly number[],
  excluded: readonly number[],
): Locality[] {
  const excludedSet = new Set(excluded);
  const ids = new Set<number>();
  if (base && radiusKm != null) {
    for (const l of all) {
      if (distanceKm(base.lat, base.lng, l.lat, l.lng) <= radiusKm) ids.add(l.id);
    }
  }
  for (const id of extras) ids.add(id);
  for (const id of excludedSet) ids.delete(id);
  const byId = new Map(all.map((l) => [l.id, l]));
  return [...ids]
    .map((id) => byId.get(id))
    .filter((l): l is Locality => l !== undefined)
    .sort((a, b) => {
      if (!base) return b.population - a.population;
      return (
        distanceKm(base.lat, base.lng, a.lat, a.lng) - distanceKm(base.lat, base.lng, b.lat, b.lng)
      );
    });
}

export function coverageSummary(
  base: Locality | null | undefined,
  radiusKm: number | null | undefined,
  extraCount: number,
): string | null {
  if (!base || radiusKm == null) return null;
  let text = `הגעה עד ${radiusKm} ק״מ מ${base.name_he}`;
  if (extraCount === 1) text += ' ועוד יישוב אחד';
  else if (extraCount > 1) text += ` ועוד ${extraCount} יישובים`;
  return text;
}

// The extras worth mentioning next to the radius: those it does not already cover
// (extra_locality_ids can hold localities inside it, e.g. after the radius grew).
export function extraLocalityCount(
  base: Locality | null | undefined,
  radiusKm: number | null | undefined,
  extras: readonly number[],
  all: readonly Locality[],
): number {
  const byId = new Map(all.map((l) => [l.id, l]));
  return extras.filter((id) => {
    const l = byId.get(id);
    return l !== undefined && !(base && radiusKm != null && isWithinRadius(base, radiusKm, l));
  }).length;
}

// The coverage row of a tutor profile: the travel line when the tutor has a base
// locality and radius, otherwise the legacy regions.
export function coverageDetail(
  base: Locality | null | undefined,
  radiusKm: number | null | undefined,
  extraCount: number,
  regions: readonly string[],
): { label: string; value: string } {
  const summary = coverageSummary(base, radiusKm, extraCount);
  return summary ? { label: 'הגעה', value: summary } : { label: 'אזורים', value: regions.join(', ') };
}

// Travel radius: the tutors.radius_km check allows 5-50; the editor moves in 5 km steps.
export const RADIUS_MIN_KM = 5;
export const RADIUS_MAX_KM = 50;
export const RADIUS_STEP_KM = 5;
export const DEFAULT_RADIUS_KM = 15;

export function snapRadius(km: number): number {
  const stepped = RADIUS_MIN_KM + Math.round((km - RADIUS_MIN_KM) / RADIUS_STEP_KM) * RADIUS_STEP_KM;
  return Math.min(RADIUS_MAX_KM, Math.max(RADIUS_MIN_KM, stepped));
}

export function isWithinRadius(base: Locality, radiusKm: number, locality: Locality): boolean {
  return distanceKm(base.lat, base.lng, locality.lat, locality.lng) <= radiusKm;
}

// Manual changes on top of the radius. An id is never in both lists.
export type CoverageEdits = { extra_locality_ids: number[]; excluded_locality_ids: number[] };

// Removes a locality from the coverage: drops it from the extras and excludes it
// (pruneCoverageEdits later drops exclusions outside the radius).
export function excludeLocality(edits: CoverageEdits, id: number): CoverageEdits {
  return {
    extra_locality_ids: edits.extra_locality_ids.filter((x) => x !== id),
    excluded_locality_ids: edits.excluded_locality_ids.includes(id)
      ? edits.excluded_locality_ids
      : [...edits.excluded_locality_ids, id],
  };
}

// Adds a locality back: lifts an exclusion, and lists it as an extra when it is outside the radius.
export function includeLocality(edits: CoverageEdits, id: number, insideRadius: boolean): CoverageEdits {
  const excluded = edits.excluded_locality_ids.filter((x) => x !== id);
  const extras =
    insideRadius || edits.extra_locality_ids.includes(id) ? edits.extra_locality_ids : [...edits.extra_locality_ids, id];
  return { extra_locality_ids: extras, excluded_locality_ids: excluded };
}

// Before saving: exclusions only matter inside the radius and extras only outside it,
// so the saved lists (and the "ועוד N יישובים" count) stay meaningful.
export function pruneCoverageEdits(
  edits: CoverageEdits,
  base: Locality | null | undefined,
  radiusKm: number | null | undefined,
  all: readonly Locality[],
): CoverageEdits {
  if (!base || radiusKm == null) return { extra_locality_ids: [...edits.extra_locality_ids], excluded_locality_ids: [] };
  const byId = new Map(all.map((l) => [l.id, l]));
  const inside = (id: number) => {
    const l = byId.get(id);
    return l !== undefined && isWithinRadius(base, radiusKm, l);
  };
  return {
    extra_locality_ids: edits.extra_locality_ids.filter((id) => byId.has(id) && !inside(id)),
    excluded_locality_ids: edits.excluded_locality_ids.filter(inside),
  };
}

// "מגיע ל-12 יישובים"
export function coverageHeadline(count: number): string {
  if (count === 0) return 'עדיין אין יישובים בטווח';
  if (count === 1) return 'מגיע ליישוב אחד';
  return `מגיע ל-${count} יישובים`;
}

// "גבעתיים, בני ברק, חולון…": the first names, with an ellipsis when more follow.
export function localityNamesPreview(names: readonly string[], max = 4): string {
  const shown = names.slice(0, max).join(', ');
  return names.length > max ? `${shown}…` : shown;
}

// CBS district names: "המרכז" -> "מחוז המרכז"; "אזור יהודה ושומרון" stays as is.
export function districtLabel(district: string): string {
  return district.startsWith('אזור') ? district : `מחוז ${district}`;
}

// "4 ק״מ", or "פחות מק״מ" for the base locality and its immediate neighbours.
export function formatKm(km: number): string {
  return km < 1 ? 'פחות מק״מ' : `${Math.round(km)} ק״מ`;
}

// In-person tutors need a base locality (replaces the old "at least one region" rule).
export function teachingModeError(m: { online: boolean; in_person: boolean; base_locality_id: number | null }): string | null {
  if (!m.online && !m.in_person) return 'יש לבחור לפחות אחד: פרונטלי או אונליין';
  if (m.in_person && m.base_locality_id == null) return 'לשיעורים פרונטליים יש לבחור יישוב בסיס';
  return null;
}

// Payment links must be https on one of these domains or their subdomains.
export const PAYMENT_HOSTS = ['payboxapp.com', 'bit.co.il', 'bitpay.co.il'] as const;

export const NOTE_MAX = 500;

export type Region = (typeof REGIONS)[number];
export type Level = (typeof LEVELS)[number];
export type Subject = (typeof SUBJECTS)[number];
export type TutorStatus = 'pending' | 'approved' | 'rejected';
export type BookingStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled';

export const REJECTION_REASON_MAX = 500;

/** Trimmed rejection note, or null when blank. */
export function trimRejectionReason(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Client-side guard; server uses the same limit in admin_set_tutor_status. */
export function rejectionReasonError(value: string | null | undefined): string | null {
  const trimmed = trimRejectionReason(value);
  if (!trimmed) return null;
  if (trimmed.length > REJECTION_REASON_MAX) return 'rejection reason too long';
  return null;
}

export type Tutor = {
  id: string;
  display_name: string;
  photo_url: string | null;
  bio: string;
  subjects: string[];
  levels: string[];
  /** Tokens `<subject>:<units>` for bagrut tracks; optional per subject. */
  bagrut_units: string[];
  regions: string[];
  online: boolean;
  in_person: boolean;
  // The cheapest lesson type; null until the tutor adds one.
  price_ils: number | null;
  // Every lesson type's price, when the query embeds them (search, favorites).
  services?: PricedService[];
  status: TutorStatus;
  is_demo: boolean;
  // Travel coverage; base and radius are both set or both null. The server
  // derives coverage_locality_ids (read-only for clients) from these.
  base_locality_id: number | null;
  radius_km: number | null;
  extra_locality_ids: number[];
  excluded_locality_ids: number[];
  coverage_locality_ids: number[];
  // Students can come to the tutor's home.
  at_home: boolean;
  // Optional; only the gender filter of some categories reads it.
  gender: TutorGender | null;
} & TutorContact &
  TutorSettings;

// Public contact details, all optional. Phones are stored as +9725XXXXXXXX.
export type TutorContact = {
  phone: string | null;
  email: string | null;
  whatsapp: string | null;
};

export type TutorFilters = {
  domain?: Domain;
  // The student's locality (CBS code): tutors who travel there, plus online tutors.
  locality?: number;
  // Several picks match a tutor who has at least one of them; absent or empty is no filter.
  levels?: string[];
  subjects?: string[];
  /** Selected bagrut unit tokens when filtering בגרויות. */
  units?: string[];
  // Online, in person in the student's area, or at the tutor's place (at_home).
  // One value or a list: a tutor matches when they offer any selected mode.
  // Absent or empty is no filter ("הכול"). A single string stays valid so older
  // saved searches and `?mode=online` links keep working.
  mode?: TeachingMode | TeachingMode[];
  maxPrice?: number;
  // Tutors with a free slot in the next 7 days (tutors_available_week).
  week?: boolean;
  // Only in a domain with the gender filter (GENDER_FILTER_DOMAINS).
  gender?: TutorGender;
};

export type TeachingMode = 'online' | 'in_person' | 'at_home';
export const TEACHING_MODES: readonly TeachingMode[] = ['online', 'in_person', 'at_home'];

// Known modes, in display order. A lone value and a list both work; anything else is dropped.
export function selectedModes(
  mode: TeachingMode | readonly string[] | null | undefined,
): TeachingMode[] | undefined {
  if (mode == null) return undefined;
  const list = typeof mode === 'string' ? [mode] : mode;
  const next = TEACHING_MODES.filter((m) => list.includes(m));
  return next.length > 0 ? next : undefined;
}

// "הכול" clears the list. Picking a mode drops "הכול". Clearing the last mode returns to "הכול".
export function toggleTeachingMode(
  current: TeachingMode | readonly TeachingMode[] | null | undefined,
  value: TeachingMode | 'all',
): TeachingMode[] | undefined {
  if (value === 'all') return undefined;
  const selected = new Set(selectedModes(current));
  if (selected.has(value)) selected.delete(value);
  else selected.add(value);
  const next = TEACHING_MODES.filter((m) => selected.has(m));
  return next.length > 0 ? next : undefined;
}

// "אצל המאמן" for fitness, "אצל המורה" for a tutoring category, "אצל בעל המקצוע" when none is chosen.
export function teachingModeLabel(mode: TeachingMode, domain?: Domain): string {
  if (mode === 'online') return 'אונליין';
  if (mode === 'in_person') return 'אצלי';
  if (!domain) return 'אצל בעל המקצוע';
  return `אצל ה${domainTerms(domain).pro}`;
}

// Collapsed-row summary. No picks is "הכול"; several are joined in display order.
export function teachingModesSummary(
  mode: TeachingMode | readonly TeachingMode[] | null | undefined,
  domain?: Domain,
): string {
  const modes = selectedModes(mode);
  return modes ? modes.map((m) => teachingModeLabel(m, domain)).join(', ') : 'הכול';
}

// `?mode=online` and `?mode=online,at_home` (also repeated params). Unknown tokens are ignored.
export function parseModeParam(value: string | readonly string[] | null | undefined): TeachingMode[] | undefined {
  if (value == null) return undefined;
  const tokens = (Array.isArray(value) ? value : [value]).flatMap((part) => part.split(',')).map((part) => part.trim());
  return selectedModes(tokens.filter(Boolean));
}

export function formatModeParam(
  mode: TeachingMode | readonly TeachingMode[] | null | undefined,
): string | undefined {
  return selectedModes(mode)?.join(',');
}

// tutors.gender: optional, checked in the database to these two values.
export type TutorGender = 'women' | 'men';
export const TUTOR_GENDERS: readonly TutorGender[] = ['women', 'men'];
export const GENDER_LABELS: Record<TutorGender, string> = { women: 'אישה', men: 'גבר' };

// Categories whose clients may care who the pro is (recurring-proposal.md, phase 2).
export const GENDER_FILTER_DOMAINS: readonly Domain[] = ['fitness'];

export function hasGenderFilter(domain: Domain | null | undefined): boolean {
  return !!domain && GENDER_FILTER_DOMAINS.includes(domain);
}

// The profile form asks for the gender when the pro works in such a category.
export function asksGender(subjects: readonly string[]): boolean {
  return GENDER_FILTER_DOMAINS.some((d) => subjects.some((s) => subjectsOf(d).includes(s)));
}

// Whether the search has any filter at all, the locality included ("ניקוי הכול").
export function hasActiveFilters(q: TutorFilters & { day?: string }): boolean {
  return [q.domain, q.locality, q.maxPrice, q.day, q.gender].some((v) => v !== undefined) ||
    !!selectedModes(q.mode)?.length ||
    !!q.week ||
    !!q.levels?.length ||
    !!q.subjects?.length ||
    !!q.units?.length;
}

// One key per chip on the home screen. The badge is this length, so it matches
// the chips a person can remove. Mode is one chip however many ways are picked.
export function filterChipKeys(q: TutorFilters & { day?: string }): string[] {
  const keys: string[] = [];
  if (q.domain) keys.push('domain');
  if (q.locality !== undefined) keys.push('locality');
  if (selectedModes(q.mode)) keys.push('mode');
  if (q.day) keys.push('day');
  if (q.week) keys.push('week');
  for (const subject of q.subjects ?? []) keys.push(`subject:${subject}`);
  for (const level of q.levels ?? []) keys.push(`level:${level}`);
  for (const token of q.units ?? []) keys.push(`unit:${token}`);
  if (q.gender) keys.push('gender');
  if (q.maxPrice !== undefined) keys.push('price');
  return keys;
}

// The number on the filter button: the same set as filterChipKeys.
export function activeFilterCount(q: TutorFilters & { day?: string }): number {
  return filterChipKeys(q).length;
}

// A PostgREST filter: `column=operator.value` in the query string, or the
// conditions inside `or=(...)` (PostgREST logic-tree syntax).
// `ov` is array overlap, so a tutor who teaches both domains matches either.
export type QueryFilter =
  | { column: string; operator: 'cs' | 'eq' | 'lte' | 'ov'; value: string }
  | { or: string };

// Postgres array literal with every element quoted, so spaces, commas, braces
// and quotes (e.g. 'תנ"ך') survive as one element.
export function pgArrayLiteral(values: readonly string[]): string {
  return `{${values.map((v) => `"${v.replace(/[\\"]/g, '\\$&')}"`).join(',')}}`;
}

// One PostgREST condition for a mode. Online ignores the student's locality;
// in-person and at-home must cover it.
function modeClause(mode: TeachingMode, locality: number | undefined): string {
  if (locality === undefined || mode === 'online') return `${mode}.is.true`;
  return `and(${mode}.is.true,coverage_locality_ids.cs.{${locality}})`;
}

// Server-side browse filters for the tutors table. With a locality, in-person
// and at-home tutors must cover it; "online" ignores it, and no mode also admits
// online tutors. Several modes match a tutor who offers any of them. `week` and
// `day` are applied by id lists, not here.
export function tutorQueryFilters(f: TutorFilters): QueryFilter[] {
  const out: QueryFilter[] = [];
  if (f.domain) out.push({ column: 'subjects', operator: 'ov', value: pgArrayLiteral(subjectsOf(f.domain)) });
  if (f.levels?.length) out.push({ column: 'levels', operator: 'ov', value: pgArrayLiteral(f.levels) });
  if (f.subjects?.length) out.push({ column: 'subjects', operator: 'ov', value: pgArrayLiteral(f.subjects) });
  if (f.units?.length && f.levels?.includes(BAGRUT_LEVEL)) {
    const bySubject = new Map<string, string[]>();
    for (const token of f.units) {
      const p = parseBagrutUnitToken(token);
      if (!p || !f.subjects?.includes(p.subject)) continue;
      const list = bySubject.get(p.subject) ?? [];
      list.push(token);
      bySubject.set(p.subject, list);
    }
    for (const [subject, selected] of bySubject) {
      const all = bagrutUnitOptions(subject).map((u) => bagrutUnitToken(subject, u));
      out.push({
        or: `bagrut_units.ov.${pgArrayLiteral(selected)},bagrut_units.not.ov.${pgArrayLiteral(all)}`,
      });
    }
  }
  const modes = selectedModes(f.mode);
  if (modes?.length === 1) {
    const mode = modes[0];
    out.push({ column: mode, operator: 'eq', value: 'true' });
    if (f.locality !== undefined && mode !== 'online') {
      out.push({ column: 'coverage_locality_ids', operator: 'cs', value: `{${f.locality}}` });
    }
  } else if (modes && modes.length > 1) {
    out.push({ or: modes.map((mode) => modeClause(mode, f.locality)).join(',') });
  } else if (f.locality !== undefined) {
    out.push({ or: `online.is.true,and(in_person.is.true,coverage_locality_ids.cs.{${f.locality}})` });
  }
  if (f.maxPrice !== undefined) out.push({ column: 'price_ils', operator: 'lte', value: String(f.maxPrice) });
  if (f.gender && hasGenderFilter(f.domain)) out.push({ column: 'gender', operator: 'eq', value: f.gender });
  return out;
}

// Why a tutor appears for the student's locality: they travel there (with the
// approximate distance from their base, when both coordinates are known), or
// they teach online. null when neither (only without a locality filter).
export type LocalityMatch = { kind: 'covers'; km: number | null } | { kind: 'online' };

export function localityMatch(
  t: Pick<Tutor, 'online' | 'in_person' | 'base_locality_id' | 'coverage_locality_ids'>,
  student: Locality,
  byId: ReadonlyMap<number, Locality>,
): LocalityMatch | null {
  if (t.in_person && t.coverage_locality_ids.includes(student.id)) {
    const base = t.base_locality_id != null ? byId.get(t.base_locality_id) : undefined;
    return { kind: 'covers', km: base ? distanceKm(base.lat, base.lng, student.lat, student.lng) : null };
  }
  return t.online ? { kind: 'online' } : null;
}

// "~8 ק״מ ממך", rounded up to the next whole km.
export function distanceLabel(km: number): string {
  return km < 1 ? 'פחות מ-1 ק״מ ממך' : `~${Math.ceil(km)} ק״מ ממך`;
}

// Lesson mode on the full profile ("אופן לימוד"). The preview card does not repeat it.
export function modeLabel(t: Pick<Tutor, 'online' | 'in_person'>): string {
  if (t.online && t.in_person) return 'היברידי';
  if (t.online) return 'אונליין';
  return t.in_person ? 'אצלי' : 'פרונטלי';
}

export const WEEK_OPEN_LABEL = 'פנוי השבוע';

// Location chip on a preview card. With a student locality: the distance when
// the tutor travels there, and nothing when the tutor is listed only because
// they teach online. Without one: a region, except a region that only repeats
// the lesson mode (that mode stays on the profile).
export function cardPlaceLabel(
  tutor: Pick<Tutor, 'online' | 'in_person' | 'regions'>,
  match: LocalityMatch | null | undefined,
): string | null {
  if (match?.kind === 'online') return null;
  if (match?.kind === 'covers') return match.km === null ? null : distanceLabel(match.km);
  const mode = modeLabel(tutor);
  const regions = tutor.regions.filter((r) => r !== mode);
  if (regions.length === 0) return null;
  return regions.length === 1 ? regions[0] : `${regions[0]} \u2066+${regions.length - 1}\u2069`;
}

// Device storage key for the student's locality (studentLocality.ts).
export const STUDENT_LOCALITY_KEY = 'mifgash.studentLocality';

// The remembered locality as stored on the device: a positive integer, else nothing.
export function parseStoredLocality(raw: string | null | undefined): number | null {
  if (!raw || !/^[1-9][0-9]{0,8}$/.test(raw)) return null;
  return Number(raw);
}

// Device storage key for the last search filters (searchMemory.ts).
export const SEARCH_FILTERS_KEY = 'mifgash.searchFilters';

// The most a search price cap may be; a typed or remembered cap is a whole number from 1 up to it.
export const SEARCH_PRICE_MAX = 9999;

// The cap typed in the price filter: a positive whole number, or undefined (no limit).
export function parseMaxPrice(raw: unknown): number | undefined {
  const n = typeof raw === 'string' ? (/^\d{1,4}$/.test(raw.trim()) ? Number(raw.trim()) : NaN) : raw;
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= SEARCH_PRICE_MAX ? n : undefined;
}

// The filters search remembers on the device: the category and its picks.
// The locality is remembered on its own (STUDENT_LOCALITY_KEY) and a chosen
// day is not kept, since it goes stale.
export type RememberedFilters = Omit<TutorFilters, 'locality'>;

const stringsOf = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

// Only known values survive, so an old or tampered entry never reaches the query.
export function rememberedFilters(input: unknown): RememberedFilters {
  if (!input || typeof input !== 'object') return {};
  const o = input as Record<string, unknown>;
  const domain = typeof o.domain === 'string' ? parseDomain(o.domain) : undefined;
  const subjectGroup = domain ? subjectsOf(domain) : DOMAIN_KEYS.flatMap(subjectsOf);
  const levelGroup = domain ? levelsOf(domain) : DOMAIN_KEYS.flatMap(levelsOf);
  const subjects = keepFilter(stringsOf(o.subjects), subjectGroup);
  const levels = keepFilter(stringsOf(o.levels), levelGroup);
  const out: RememberedFilters = {};
  if (domain) out.domain = domain;
  if (subjects) out.subjects = subjects;
  if (levels) out.levels = levels;
  const units = pruneBagrutUnits(stringsOf(o.units), subjects ?? [], levels ?? []);
  if (units) out.units = units;
  const mode = selectedModes(typeof o.mode === 'string' ? [o.mode] : stringsOf(o.mode));
  if (mode) out.mode = mode;
  const maxPrice = typeof o.maxPrice === 'number' ? parseMaxPrice(o.maxPrice) : undefined;
  if (maxPrice !== undefined) out.maxPrice = maxPrice;
  if (o.week === true) out.week = true;
  if (hasGenderFilter(domain) && TUTOR_GENDERS.some((g) => g === o.gender)) out.gender = o.gender as TutorGender;
  return out;
}

// The stored text for the filters, or null when nothing is worth keeping.
// A non-default sort is kept with them. "הכי קרוב" is kept only while a
// locality is selected (the locality itself lives in its own key).
export function serializeRememberedFilters(q: TutorFilters, sort?: TutorSort): string | null {
  const kept: RememberedFilters & { sort?: TutorSort } = { ...rememberedFilters(q) };
  if (sort && sort !== 'recommended' && !(sort === 'nearest' && q.locality === undefined)) kept.sort = sort;
  return Object.keys(kept).length > 0 ? JSON.stringify(kept) : null;
}

export function parseRememberedFilters(raw: string | null | undefined): RememberedFilters {
  if (!raw) return {};
  try {
    return rememberedFilters(JSON.parse(raw));
  } catch {
    return {};
  }
}

const TUTOR_SORTS: readonly TutorSort[] = [
  'recommended',
  'price_asc',
  'price_desc',
  'rating',
  'popular',
  'nearest',
  'earliest',
];

function isTutorSort(value: unknown): value is TutorSort {
  return typeof value === 'string' && (TUTOR_SORTS as readonly string[]).includes(value);
}

// The sort stored beside the filters, or null when the entry has none.
// "הכי קרוב" is kept here; the caller drops it when no locality is selected.
export function parseRememberedSort(raw: string | null | undefined): TutorSort | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { sort?: unknown };
    return isTutorSort(parsed?.sort) ? parsed.sort : null;
  } catch {
    return null;
  }
}

// The sort to show. "הכי קרוב" needs a locality; anything else unknown is "מומלצים".
export function sortToApply(sort: TutorSort | null, hasLocality: boolean): TutorSort {
  if (!sort || !isTutorSort(sort)) return 'recommended';
  if (sort === 'nearest' && !hasLocality) return 'recommended';
  return sort;
}

// Puts the remembered filters under the query. Fields already set (a `?c=` or
// `?mode=` link) stay, and a linked category drops picks from another one.
// The locality and a chosen day are left as they are.
export function applyRememberedFilters<T extends TutorFilters>(current: T, remembered: RememberedFilters): T {
  const stored = rememberedFilters(remembered);
  if (Object.keys(stored).length === 0) return current;
  const link = rememberedFilters(current);
  const next: TutorFilters = { ...stored, ...link };
  if (link.domain) {
    const subjects = keepFilter(next.subjects, subjectsOf(link.domain));
    const levels = keepFilter(next.levels, levelsOf(link.domain));
    const units = pruneBagrutUnits(next.units, subjects ?? [], levels ?? []);
    next.domain = link.domain;
    if (subjects) next.subjects = subjects;
    else delete next.subjects;
    if (levels) next.levels = levels;
    else delete next.levels;
    if (units) next.units = units;
    else delete next.units;
    if (!hasGenderFilter(link.domain)) delete next.gender;
  }
  if (current.locality !== undefined) next.locality = current.locality;
  return { ...current, ...next };
}

// Adds the value when absent, removes it when present; no picks left is no filter.
export function toggleFilter(picks: readonly string[] | undefined, value: string): string[] | undefined {
  const next = picks?.includes(value) ? picks.filter((v) => v !== value) : [...(picks ?? []), value];
  return next.length > 0 ? next : undefined;
}

// Keeps only the picks inside the group; no picks left is no filter.
export function keepFilter(picks: readonly string[] | undefined, group: readonly string[]): string[] | undefined {
  const next = valuesIn(picks ?? [], group);
  return next.length > 0 ? next : undefined;
}

// "מתמטיקה +1": the first pick and how many more, the count in an LTR isolate
// so bidi keeps the plus sign before the number.
export function pickSummary(picks: readonly string[]): string {
  return picks.length > 1 ? `${picks[0]} \u2066+${picks.length - 1}\u2069` : (picks[0] ?? '');
}

// Returns a Hebrew error message, or null when the note is valid (it is optional).
export function validateBooking(input: { note: string }): string | null {
  if (input.note.trim().length > NOTE_MAX) return `ההודעה ארוכה מדי (עד ${NOTE_MAX} תווים)`;
  return null;
}

// Parses the link the way the browser will and returns its normalized form
// (the value to save), or a Hebrew error message.
export function normalizePaymentUrl(input: string): { url: string } | { error: string } {
  let parsed: URL;
  try {
    parsed = new URL(input.trim());
  } catch {
    return { error: 'קישור התשלום חייב להתחיל ב-https://' };
  }
  if (parsed.protocol !== 'https:') return { error: 'קישור התשלום חייב להתחיל ב-https://' };
  const host = parsed.hostname;
  const allowed =
    !parsed.username &&
    !parsed.password &&
    PAYMENT_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
  return allowed ? { url: parsed.href } : { error: 'יש להזין קישור PayBox או Bit' };
}

// The optional payment link: empty means no link (null).
export function optionalPaymentUrl(input: string): { url: string | null } | { error: string } {
  return input.trim() ? normalizePaymentUrl(input) : { url: null };
}

// The stored payment link to show a student, or null when there is none or it
// is not an allow-listed https link.
export function visiblePaymentUrl(stored: string | null | undefined): string | null {
  if (!stored) return null;
  const normalized = normalizePaymentUrl(stored);
  return 'url' in normalized ? normalized.url : null;
}

export type TutorPaymentInput = {
  accepts_bit: boolean;
  accepts_paybox: boolean;
  accepts_cash: boolean;
  payment_phone: string;
};

export type TutorPaymentStored = {
  accepts_bit: boolean;
  accepts_paybox: boolean;
  accepts_cash: boolean;
  payment_phone: string | null;
};

// Validates tutor payment-method flags and phone for save.
export function parseTutorPayment(
  input: TutorPaymentInput,
): { values: TutorPaymentStored } | { errors: { payment_phone?: string } } {
  const needsPhone = input.accepts_bit || input.accepts_paybox;
  if (!needsPhone) {
    return {
      values: {
        accepts_bit: false,
        accepts_paybox: false,
        accepts_cash: input.accepts_cash,
        payment_phone: null,
      },
    };
  }
  const phone = normalizeIsraeliPhone(input.payment_phone);
  if ('error' in phone) return { errors: { payment_phone: phone.error } };
  return {
    values: {
      accepts_bit: input.accepts_bit,
      accepts_paybox: input.accepts_paybox,
      accepts_cash: input.accepts_cash,
      payment_phone: phone.phone,
    },
  };
}

export type PaymentLines = {
  methodLines: string[];
  cashLine: string | null;
  paymentUrl: string | null;
  copyPhone: string | null;
  showPanel: boolean;
};

// What a student sees for payment on a confirmed lesson.
export function paymentLines(stored: {
  accepts_bit: boolean;
  accepts_paybox: boolean;
  accepts_cash: boolean;
  payment_phone: string | null;
  payment_url: string | null | undefined;
}): PaymentLines {
  const paymentUrl = visiblePaymentUrl(stored.payment_url);
  const methodLines: string[] = [];
  let copyPhone: string | null = null;
  if (stored.payment_phone && (stored.accepts_bit || stored.accepts_paybox)) {
    const formatted = `\u2066${formatIsraeliPhone(stored.payment_phone)}\u2069`;
    copyPhone = stored.payment_phone;
    if (stored.accepts_bit && stored.accepts_paybox) {
      methodLines.push(`Bit או PayBox למספר ${formatted}`);
    } else if (stored.accepts_bit) {
      methodLines.push(`Bit למספר ${formatted}`);
    } else {
      methodLines.push(`PayBox למספר ${formatted}`);
    }
  }
  const cashLine = stored.accepts_cash ? 'אפשר לשלם גם במזומן' : null;
  const showPanel = methodLines.length > 0 || cashLine !== null || paymentUrl !== null;
  return { methodLines, cashLine, paymentUrl, copyPhone, showPanel };
}

// Contact and photo ---------------------------------------------------------

export const EMAIL_MAX = 254;
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const AVATAR_SIZE = 512;
export const AVATAR_MAX_BYTES = 300 * 1024;

// Israeli mobile numbers only: 05X-XXXXXXX with optional spaces and dashes,
// or +9725… / 9725…. Mirrored in SQL by the 0007 backfill.
export function normalizeIsraeliPhone(input: string): { phone: string } | { error: string } {
  const digits = input.replace(/[\s-]/g, '');
  const match = /^0(5\d{8})$/.exec(digits) ?? /^\+?972(5\d{8})$/.exec(digits) ?? /^(5\d{8})$/.exec(digits);
  if (!match) return { error: 'יש להזין מספר נייד ישראלי, למשל 050-1234567' };
  return { phone: `+972${match[1]}` };
}

// "+972501234567" -> "050-1234567"
export function formatIsraeliPhone(phone: string): string {
  const local = `0${phone.slice(4)}`;
  return `${local.slice(0, 3)}-${local.slice(3)}`;
}

// Auth stores "972501234567". The contact field shows "050-1234567", or '' when
// the value is not an Israeli mobile (so a pro form is not prefilled with junk).
export function accountPhoneField(phone: string | null | undefined): string {
  if (!phone) return '';
  const normalized = normalizeIsraeliPhone(phone);
  return 'phone' in normalized ? formatIsraeliPhone(normalized.phone) : '';
}

// What a login signed in with: its email, else its phone (Supabase stores
// "972501234567") as an LTR-isolated "050-1234567".
export function accountLabel(user: { email?: string | null; phone?: string | null }): string {
  if (user.email) return user.email;
  if (!user.phone) return '';
  const normalized = normalizeIsraeliPhone(user.phone);
  return `⁦${'phone' in normalized ? formatIsraeliPhone(normalized.phone) : user.phone}⁩`;
}

// "+972501234567" -> "https://wa.me/972501234567"
export function whatsappLink(phone: string): string {
  return `https://wa.me/${phone.slice(1)}`;
}

// A WhatsApp link that opens the chat picker with the message filled in.
export function whatsappShareLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function normalizeEmail(input: string): { email: string } | { error: string } {
  const email = input.trim();
  if (email.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: 'כתובת המייל אינה תקינה' };
  }
  return { email };
}

export const TUTOR_CONTACT_REQUIRED = 'יש להזין לפחות טלפון או מייל, כדי שתלמידים יוכלו ליצור קשר';

// A tutor profile needs a phone or an email (trigger tutors_require_contact,
// migration 0047). A separate WhatsApp number alone does not count.
export function tutorContactError(contact: {
  phone: string | null;
  email: string | null;
  whatsapp?: string | null;
}): string | null {
  return contact.phone?.trim() || contact.email?.trim() ? null : TUTOR_CONTACT_REQUIRED;
}

export type ContactInput = { phone: string; email: string; whatsapp: string; whatsapp_same: boolean };
export type ContactErrors = Partial<Record<'phone' | 'email' | 'whatsapp' | 'contact', string>>;

// The contact details to save, or a message per invalid field. A phone or an
// email is required; a separate WhatsApp number alone does not count.
export function parseTutorContact(f: ContactInput): { values: TutorContact } | { errors: ContactErrors } {
  const errors: ContactErrors = {};
  const phone = f.phone.trim() ? normalizeIsraeliPhone(f.phone) : null;
  if (phone && 'error' in phone) errors.phone = phone.error;
  const email = f.email.trim() ? normalizeEmail(f.email) : null;
  if (email && 'error' in email) errors.email = email.error;
  const whatsapp = !f.whatsapp_same && f.whatsapp.trim() ? normalizeIsraeliPhone(f.whatsapp) : null;
  if (whatsapp && 'error' in whatsapp) errors.whatsapp = whatsapp.error;
  const contact = tutorContactError({ phone: f.phone, email: f.email });
  if (contact) errors.contact = contact;
  if (Object.keys(errors).length > 0) return { errors };
  const phoneValue = phone && 'phone' in phone ? phone.phone : null;
  return {
    values: {
      phone: phoneValue,
      email: email && 'email' in email ? email.email : null,
      whatsapp: f.whatsapp_same ? phoneValue : whatsapp && 'phone' in whatsapp ? whatsapp.phone : null,
    },
  };
}

// After an upload whose photo_url update failed: a first upload is an orphan
// and is removed; with an earlier photo the fixed path is still referenced.
export function avatarCleanupOnFailedSave(previousPhotoUrl: string | null): boolean {
  return previousPhotoUrl === null;
}

export function isAllowedImageType(mime: string): boolean {
  return (AVATAR_TYPES as readonly string[]).includes(mime);
}

// The centred square of a width x height image, for a cover crop.
export function coverCrop(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  return { sx: Math.floor((width - size) / 2), sy: Math.floor((height - size) / 2), size };
}

const TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  pending: ['confirmed', 'declined', 'cancelled'],
  confirmed: ['cancelled'],
  declined: [],
  cancelled: [],
};

export function canTransition(from: string, to: string): boolean {
  if (!Object.hasOwn(TRANSITIONS, from)) return false;
  return TRANSITIONS[from as BookingStatus].includes(to as BookingStatus);
}

export const ACTIVE_STATUSES: readonly BookingStatus[] = ['pending', 'confirmed'];

// Calendar ------------------------------------------------------------------
// Every local time is Asia/Jerusalem. A day is "YYYY-MM-DD"; times of day are
// minutes from local midnight.

export const TIME_ZONE = 'Asia/Jerusalem';
export const SLOT_STEP_MIN = 15;
export const DAY_START_MIN = 6 * 60;
export const DAY_END_MIN = 24 * 60;
// Weekly lessons for regular students (tutor_lesson_series). Lesson types use the wider range below.
export const LESSON_MINUTES = [30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180] as const;
// A service the pro names themselves: 10–300 minutes, in steps of 5. Quick chips cover the common lengths.
export const SERVICE_NAME_MAX = 40;
export const SERVICE_MINUTES_MIN = 10;
export const SERVICE_MINUTES_MAX = 300;
export const SERVICE_MINUTES_STEP = 5;
export const SERVICE_MINUTE_CHIPS = [30, 45, 60, 90, 120] as const;
export const SERVICE_MINUTES_ERROR = 'משך בין 10 ל-300 דקות, בקפיצות של 5';
export const REVIEW_MAX = 500;
export const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'] as const;

export type TutorSettings = {
  buffer_min: number;
  horizon_days: number;
  min_notice_hours: number;
  cancel_window_hours: number;
  auto_confirm: boolean;
};

export const SETTINGS_LIMITS = {
  buffer_min: { min: 0, max: 60, label: 'הפסקה בין שיעורים (דקות)' },
  horizon_days: { min: 1, max: 60, label: 'כמה ימים מראש אפשר להזמין' },
  min_notice_hours: { min: 0, max: 72, label: 'התראה מינימלית (שעות)' },
  cancel_window_hours: { min: 0, max: 72, label: 'ביטול עד (שעות לפני השיעור)' },
} as const;

export type NumericSetting = keyof typeof SETTINGS_LIMITS;

export type LessonType = {
  id: string;
  tutor_id: string;
  name: string;
  minutes: number;
  price_ils: number;
  // Display-only punch card. Both null, or both set. Never the booked price.
  package_sessions: number | null;
  package_price_ils: number | null;
};
export type AvailabilityRule = { id: string; tutor_id: string; weekday: number; start_min: number; end_min: number };
export type TimeOff = { id: string; tutor_id: string; first_day: string; last_day: string };
// A blocked time range [start, end). Rows without a status come from
// tutor_busy, which returns only active bookings.
export type BusyRange = { start: string; end: string; status?: BookingStatus };

export type JerusalemParts = {
  day: string;
  year: number;
  month: number;
  date: number;
  hour: number;
  minute: number;
  weekday: number;
};

const partsFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDayParts(day: string): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
}

export function weekdayOf(day: string): number {
  const [y, m, d] = parseDayParts(day);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = parseDayParts(day);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = parseDayParts(from);
  const [y2, m2, d2] = parseDayParts(to);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

// [year, month, date, hour, minute, second] of an instant on Israel's clocks.
function wallClock(instant: Date): number[] {
  const f = Object.fromEntries(partsFormat.formatToParts(instant).map((p) => [p.type, p.value]));
  return [f.year, f.month, f.day, f.hour, f.minute, f.second].map(Number);
}

// Wall-clock fields of an instant in Israel.
export function jerusalemParts(instant: Date): JerusalemParts {
  const [year, month, date, hour, minute] = wallClock(instant);
  const day = `${year}-${pad(month)}-${pad(date)}`;
  return { day, year, month, date, hour, minute, weekday: weekdayOf(day) };
}

export function jerusalemDay(instant: Date): string {
  return jerusalemParts(instant).day;
}

// Israel's UTC offset (minutes) at an instant.
function offsetAt(instant: number): number {
  const [y, mo, d, h, mi, sec] = wallClock(new Date(instant));
  return Math.round((Date.UTC(y, mo - 1, d, h, mi, sec) - Math.floor(instant / 1000) * 1000) / 60_000);
}

// The instant of an Israel wall-clock time (day + minutes from midnight).
export function zonedToUtc(day: string, minutes: number): Date {
  const [y, m, d] = parseDayParts(day);
  const asUtc = Date.UTC(y, m - 1, d, 0, minutes);
  const first = asUtc - offsetAt(asUtc) * 60_000;
  return new Date(asUtc - offsetAt(first) * 60_000);
}

// The same Israel weekday and time of day, in the week after the one `now`
// falls in (weeks start on Sunday). Null when either instant is invalid.
// The slot picker preselects it only when that instant is still free.
export function sameSlotNextWeek(startsAt: string, now: Date): Date | null {
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(now.getTime())) return null;
  const src = jerusalemParts(start);
  const today = jerusalemDay(now);
  const nextWeekStart = addDays(today, 7 - weekdayOf(today));
  let day = addDays(nextWeekStart, src.weekday);
  let instant = zonedToUtc(day, src.hour * 60 + src.minute);
  if (instant.getTime() <= now.getTime()) {
    day = addDays(day, 7);
    instant = zonedToUtc(day, src.hour * 60 + src.minute);
  }
  return instant;
}

// "HH:MM" on the 15-minute grid between 06:00 and 24:00, as minutes; else null.
export function parseTimeOfDay(input: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(input.trim());
  if (!match) return null;
  const [h, m] = [Number(match[1]), Number(match[2])];
  const total = h * 60 + m;
  if (m >= 60 || total % SLOT_STEP_MIN !== 0 || total < DAY_START_MIN || total > DAY_END_MIN) return null;
  return total;
}

export function formatTimeOfDay(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export type SlotPeriod = 'morning' | 'afternoon' | 'evening';

const SLOT_PERIODS: SlotPeriod[] = ['morning', 'afternoon', 'evening'];

function slotPeriod(instant: Date): SlotPeriod {
  const { hour } = jerusalemParts(instant);
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

// Israel-local morning / afternoon / evening buckets; empty groups omitted, slot order kept.
export function groupSlotsByPeriod(slots: readonly Date[]): { period: SlotPeriod; slots: Date[] }[] {
  const buckets: Record<SlotPeriod, Date[]> = { morning: [], afternoon: [], evening: [] };
  for (const slot of slots) buckets[slotPeriod(slot)].push(slot);
  return SLOT_PERIODS.filter((p) => buckets[p].length > 0).map((period) => ({ period, slots: buckets[period] }));
}

export const SLOT_PERIOD_LABEL: Record<SlotPeriod, string> = {
  morning: 'בוקר',
  afternoon: 'צהריים',
  evening: 'ערב',
};

/** Tutor sheet / book screen copy for when a booking may be cancelled (or rescheduled). */
export function cancelBeforeLessonPhrase(hours: number, opts?: { reschedule?: boolean }): string {
  if (hours === 0) return opts?.reschedule ? 'אפשר לבטל או להעביר עד תחילת השיעור' : 'אפשר לבטל עד תחילת השיעור';
  const prefix = opts?.reschedule ? 'ביטול או העברה עד' : 'ביטול עד';
  return hours === 1 ? `${prefix} שעה לפני השיעור` : `${prefix} ${hours} שעות לפני השיעור`;
}

/** My lessons: shown once the student can no longer cancel or move a lesson. */
export function closedChangeNotice(hours: number): string {
  return `${cancelBeforeLessonPhrase(hours, { reschedule: true })}. לשינוי יש לפנות לבעל המקצוע.`;
}

/** Book screen "מה קורה אחרי" copy: how late a lesson may be cancelled or moved. */
export function changeTimeQuestion(hours: number): string {
  const question = 'צריך לבטל או לשנות מועד?';
  if (hours === 0) return `${question} אפשר עד תחילת השיעור.`;
  return hours === 1 ? `${question} אפשר עד שעה לפני השיעור.` : `${question} אפשר עד ${hours} שעות לפני השיעור.`;
}

/** Tutor booking sheet notice: how late a lesson may be cancelled. */
export function cancelAllowedPhrase(hours: number): string {
  if (hours === 0) return 'אפשר לבטל עד תחילת השיעור.';
  return hours === 1 ? 'אפשר לבטל עד שעה לפני השיעור.' : `אפשר לבטל עד ${hours} שעות לפני השיעור.`;
}

/** "מועד אחד" / "12 מועדים". */
export function slotCountLabel(count: number): string {
  return count === 1 ? 'מועד אחד' : `${count} מועדים`;
}

/** Server booking RPC error text -> Hebrew UI copy. */
// Demo tutors (tutors.is_demo) show the profile but take no bookings.
export const DEMO_TUTOR_LABEL = 'מורה לדוגמה';
export const DEMO_TUTOR_NOTE = 'זה פרופיל לדוגמה, אי אפשר להזמין שיעור.';

// Second overlapping pending/confirmed row: bookings_no_overlap, or create_booking's
// tutor-row lock reporting the slot gone. Shown as-is in the booking and move sheets.
export const SLOT_TAKEN_MESSAGE = 'השעה הזו כבר נתפסה, בחרו שעה אחרת';

export function mapBookingError(message: string, moving: boolean): string {
  if (/demo tutor/.test(message)) return moving ? 'זה פרופיל לדוגמה, אי אפשר להעביר את השיעור.' : DEMO_TUTOR_NOTE;
  if (/not available|bookings_no_overlap|exclusion constraint/i.test(message)) return SLOT_TAKEN_MESSAGE;
  if (/choose a student/.test(message)) return 'יש לבחור בשביל מי השיעור.';
  if (/cancellation window/.test(message)) return 'עבר מועד הביטול, ולכן אי אפשר להעביר את השיעור.';
  return moving ? 'ההעברה נכשלה. נסו שוב.' : 'ההזמנה נכשלה. נסו שוב.';
}

// A real calendar date "YYYY-MM-DD"; else null.
export function parseDay(input: string): string | null {
  const day = input.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return addDays(day, 0) === day ? day : null;
}

// ASCII digits only; for numeric text fields (typing and paste).
export function digitsOnly(text: string): string {
  return text.replace(/\D/g, '');
}

// A custom service length: whole minutes from 10 to 300, in steps of 5. Else null.
export function parseServiceMinutes(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (n < SERVICE_MINUTES_MIN || n > SERVICE_MINUTES_MAX || n % SERVICE_MINUTES_STEP !== 0) return null;
  return n;
}

// Required service name, at most SERVICE_NAME_MAX characters after trimming.
export function serviceNameError(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'יש לתת שם לשירות';
  if (trimmed.length > SERVICE_NAME_MAX) return 'השם יכול להכיל עד 40 תווים';
  return null;
}

export type CustomServiceInput = {
  name: string;
  minutes: string;
  price: string;
  packageSessions?: string;
  packagePrice?: string;
};

// A filled-in custom service, or the first Hebrew error. Price is whole shekels, 0 included.
export function parseCustomService(
  input: CustomServiceInput,
  priceMax: number,
): { name: string; minutes: number; price: number } | { error: string } {
  const name = serviceNameError(input.name);
  if (name) return { error: name };
  const minutes = parseServiceMinutes(input.minutes);
  if (minutes === null) return { error: SERVICE_MINUTES_ERROR };
  const price = parsePrice(input.price, priceMax);
  if (price === null) return { error: 'יש להזין מחיר בשקלים, במספר שלם' };
  return { name: input.name.trim(), minutes, price };
}

// True when the custom-service form has a name, a price or a punch card, so leaving the step should keep it.
export function customServiceStarted(input: CustomServiceInput): boolean {
  return (
    input.name.trim() !== '' ||
    input.price.trim() !== '' ||
    (input.packageSessions ?? '').trim() !== '' ||
    (input.packagePrice ?? '').trim() !== ''
  );
}

// Whole shekels in 0..max (0 is a free service); else null.
export function parsePrice(raw: string, max: number): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return n <= max ? n : null;
}

export const FREE_PRICE_LABEL = 'חינם';

// A punch card is display-only. Bounds match lesson_types_package_check.
export const PACKAGE_SESSIONS_MAX = 999;
export const PACKAGE_PRICE_MAX = 10_000_000;
export const PACKAGE_PAYMENT_NOTE = 'התשלום נעשה ישירות בין הלקוח לבעל המקצוע.';

export type LessonPackage = { sessions: number; price_ils: number };

function groupedIls(n: number): string {
  return `₪${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

// "כרטיסייה של 10 ב-₪1,600". The price is an LTR isolate so the shekel sign stays with the amount.
export function formatPackage(sessions: number, priceIls: number): string {
  return `כרטיסייה של ${sessions} ב-\u2066${groupedIls(priceIls)}\u2069`;
}

// Null unless both stored columns are a valid pair. A half-filled row is not shown.
export function packageLabel(sessions: number | null | undefined, priceIls: number | null | undefined): string | null {
  if (sessions == null || priceIls == null) return null;
  if (!Number.isInteger(sessions) || !Number.isInteger(priceIls)) return null;
  if (sessions < 1 || priceIls < 1 || sessions > PACKAGE_SESSIONS_MAX || priceIls > PACKAGE_PRICE_MAX) return null;
  return formatPackage(sessions, priceIls);
}

function positiveInt(raw: string, max: number): number | null {
  if (!/^\d+$/.test(raw) || raw.length > String(max).length) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > max) return null;
  return n;
}

// Empty fields mean no punch card. One side alone, zero, or a non-integer is an error.
export function parsePackage(sessionsRaw: string, priceRaw: string): LessonPackage | null | { error: string } {
  const sessions = sessionsRaw.trim();
  const price = priceRaw.trim();
  if (!sessions && !price) return null;
  if (!sessions || !price) return { error: 'כרטיסייה צריכה מספר מפגשים ומחיר' };
  const sessionsN = positiveInt(sessions, PACKAGE_SESSIONS_MAX);
  const priceN = positiveInt(price, PACKAGE_PRICE_MAX);
  if (sessionsN === null || priceN === null) {
    const digits = /^\d+$/.test(sessions) && /^\d+$/.test(price);
    const over =
      digits &&
      (sessions.length > String(PACKAGE_SESSIONS_MAX).length ||
        price.length > String(PACKAGE_PRICE_MAX).length ||
        Number(sessions) > PACKAGE_SESSIONS_MAX ||
        Number(price) > PACKAGE_PRICE_MAX);
    return { error: over ? 'עד 999 מפגשים, ובמחיר עד ₪10,000,000' : 'יש להזין מספר שלם וחיובי' };
  }
  return { sessions: sessionsN, price_ils: priceN };
}

export function packageColumns(pkg: LessonPackage | null): { package_sessions: number | null; package_price_ils: number | null } {
  return pkg
    ? { package_sessions: pkg.sessions, package_price_ils: pkg.price_ils }
    : { package_sessions: null, package_price_ils: null };
}

// A private punch counter on a regular student (migration 0062). The size
// matches a display-only package. Nothing decrements it except a manual tap.
export const PUNCH_LOW_REMAINING = 2;

export type PunchState = { size: number; remaining: number };

// Null unless both numbers are a valid card: size 1..999, remaining 0..size.
export function punchPair(size: number | null | undefined, remaining: number | null | undefined): PunchState | null {
  if (size == null || remaining == null) return null;
  if (!Number.isInteger(size) || !Number.isInteger(remaining)) return null;
  if (size < 1 || size > PACKAGE_SESSIONS_MAX || remaining < 0 || remaining > size) return null;
  return { size, remaining };
}

// "נשארו 2 מתוך 10". One left uses the singular.
export function punchLine(remaining: number, size: number): string {
  if (remaining === 1) return `נשאר 1 מתוך ${size}`;
  return `נשארו ${remaining} מתוך ${size}`;
}

// A quiet note when the card is about to run out. Two left stays on the
// month list (PUNCH_LOW_REMAINING) without this extra line.
export function punchHint(remaining: number): string | null {
  if (remaining <= 0) return 'הכרטיסייה נגמרה';
  if (remaining === 1) return 'נשאר מפגש אחרון';
  return null;
}

// Empty, zero, or above the package bound is an error. A blank is not zero.
export function parsePunchSize(raw: string): number | { error: string } {
  const text = raw.trim();
  if (!text) return { error: 'יש להזין מספר מפגשים' };
  if (!/^\d+$/.test(text)) return { error: 'יש להזין מספר שלם וחיובי' };
  const n = Number(text);
  if (!Number.isInteger(n) || n < 1) return { error: 'יש להזין מספר שלם וחיובי' };
  if (n > PACKAGE_SESSIONS_MAX) return { error: 'עד 999 מפגשים' };
  return n;
}

export type PunchSuggestion = { sessions: number; priceIls: number | null };

type PunchSeries = { lesson_type_id: string | null };
type PunchLessonType = { id: string; package_sessions: number | null; package_price_ils: number | null };

function packageOffer(t: PunchLessonType): { sessions: number; priceIls: number } | null {
  if (packageLabel(t.package_sessions, t.package_price_ils) === null) return null;
  return { sessions: t.package_sessions as number, priceIls: t.package_price_ils as number };
}

// One shared session count, and the price only when every offer agrees on it.
function onePunchSize(offers: readonly { sessions: number; priceIls: number }[]): PunchSuggestion | null {
  if (offers.length === 0) return null;
  const sessions = new Set(offers.map((o) => o.sessions));
  if (sessions.size !== 1) return null;
  const prices = new Set(offers.map((o) => o.priceIls));
  return { sessions: offers[0].sessions, priceIls: prices.size === 1 ? offers[0].priceIls : null };
}

// Default size for a new card. Linked services win: one package size among
// them is the default, and two different sizes are not guessed. With no
// linked package, the tutor's services are used only when they all share one size.
export function suggestedPunch(series: readonly PunchSeries[], lessonTypes: readonly PunchLessonType[]): PunchSuggestion | null {
  const byId = new Map(lessonTypes.map((t) => [t.id, t]));
  const linked: { sessions: number; priceIls: number }[] = [];
  let linkedType = false;
  for (const s of series) {
    if (!s.lesson_type_id) continue;
    const type = byId.get(s.lesson_type_id);
    if (!type) continue;
    linkedType = true;
    const offer = packageOffer(type);
    if (offer) linked.push(offer);
  }
  if (linked.length > 0) return onePunchSize(linked);
  if (linkedType) return null;
  return onePunchSize(lessonTypes.flatMap((t) => {
    const offer = packageOffer(t);
    return offer ? [offer] : [];
  }));
}

export type LowPunch = { studentId: string; name: string; size: number; remaining: number };

export function formatPrice(ils: number): string {
  return ils === 0 ? FREE_PRICE_LABEL : `₪${ils}`;
}

// "החל מ-" stays on the same line as the amount. The price is an LTR isolate.
export function fromPriceLabel(ils: number): string {
  return `החל מ-\u2066${formatPrice(ils)}\u2069`;
}

// Profession-neutral: a coach is not "מורה".
export function bookingApprovalLine(autoConfirm: boolean): string {
  return autoConfirm ? 'השיעור נקבע מיד עם ההזמנה.' : 'כל הזמנה נשלחת לבעל המקצוע לאישור.';
}

// A sum of shekels, including 0. A free lesson is a real price (formatPrice);
// this is for totals, where "חינם" would hide an empty month.
export function formatIls(n: number): string {
  return groupedIls(n);
}

// The "החל מ-" price: the lowest paid price, or 0 when every service is free.
// Mirrors lesson_types_sync_price, which keeps tutors.price_ils on this value.
export function startingPrice(prices: number[]): number | null {
  const paid = prices.filter((p) => p > 0);
  if (paid.length > 0) return Math.min(...paid);
  return prices.length > 0 ? 0 : null;
}

export type PricedService = { name: string; minutes: number; price_ils: number };

const INTRO_SERVICE = 'היכרות';
const FULL_SESSION_MINUTES = 45;

// The service a profile leads with. An intro call never sets the headline
// price, and a full session (45+ minutes) wins over a short one; among those
// the cheapest paid service. Falls back step by step, so any list has one.
export function mainService<T extends PricedService>(types: readonly T[]): T | null {
  if (types.length === 0) return null;
  const narrow = (pool: readonly T[], keep: (t: T) => boolean) => {
    const kept = pool.filter(keep);
    return kept.length > 0 ? kept : pool;
  };
  let pool = narrow(types, (t) => !t.name.includes(INTRO_SERVICE));
  pool = narrow(pool, (t) => t.minutes >= FULL_SESSION_MINUTES);
  pool = narrow(pool, (t) => t.price_ils > 0);
  return pool.reduce((best, t) => (t.price_ils < best.price_ils ? t : best));
}

// The public price of a profile: the main service ("₪190", "ל-60 דק׳"), and
// "החל מ-₪50" as a second line only when another service is cheaper.
export function servicePriceSummary(
  types: readonly PricedService[],
): { price: string; per: string; headline: string; from: string | null } | null {
  const main = mainService(types);
  if (!main) return null;
  const price = formatPrice(main.price_ils);
  const per = main.price_ils === 0 ? '' : `ל-${main.minutes} דק׳`;
  const from = startingPrice(types.map((t) => t.price_ils));
  return {
    price,
    per,
    headline: per ? `${price} ${per}` : price,
    from: from !== null && from < main.price_ils ? fromPriceLabel(from) : null,
  };
}

// The price on a search card or the profile hero: the main service when the
// services are known, else the stored "החל מ-" price.
export function profilePrice(
  services: readonly PricedService[] | null | undefined,
  startingIls: number | null,
): { price: string; per: string } | null {
  const summary = services ? servicePriceSummary(services) : null;
  if (summary) return { price: summary.price, per: summary.per };
  if (startingIls === null) return null;
  return { price: startingIls === 0 ? FREE_PRICE_LABEL : fromPriceLabel(startingIls), per: '' };
}

export function validateSettings(s: TutorSettings): string | null {
  for (const key of Object.keys(SETTINGS_LIMITS) as NumericSetting[]) {
    const { min, max, label } = SETTINGS_LIMITS[key];
    if (!Number.isInteger(s[key]) || s[key] < min || s[key] > max) return `${label}: מספר שלם בין ${min} ל-${max}`;
  }
  return null;
}

export type SlotInput = {
  day: string;
  now: Date;
  lessonMinutes: number;
  rules: readonly Pick<AvailabilityRule, 'weekday' | 'start_min' | 'end_min'>[];
  timeOff: readonly Pick<TimeOff, 'first_day' | 'last_day'>[];
  busy: readonly BusyRange[];
  settings: Pick<TutorSettings, 'buffer_min' | 'horizon_days' | 'min_notice_hours'>;
};

// Mirrors public.free_slots_at (supabase/migrations/0003_calendar.sql): a slot
// starts every 15 minutes inside a weekly range and ends by its end, is at
// least min_notice_hours after now, lies within horizon_days of today, avoids
// days off, and [start, end + buffer) overlaps no active booking.
export function computeSlots(input: SlotInput): Date[] {
  const { day, now, lessonMinutes, settings } = input;
  const ahead = daysBetween(jerusalemDay(now), day);
  if (ahead < 0 || ahead >= settings.horizon_days) return [];
  if (input.timeOff.some((t) => t.first_day <= day && day <= t.last_day)) return [];
  const earliest = now.getTime() + settings.min_notice_hours * 3_600_000;
  const busy = input.busy
    .filter((b) => !b.status || ACTIVE_STATUSES.includes(b.status))
    .map((b) => [Date.parse(b.start), Date.parse(b.end)] as const);
  const weekday = weekdayOf(day);
  const slots: Date[] = [];
  for (const rule of input.rules) {
    if (rule.weekday !== weekday) continue;
    for (let m = rule.start_min; m + lessonMinutes <= rule.end_min; m += SLOT_STEP_MIN) {
      const start = zonedToUtc(day, m).getTime();
      const blockedUntil = start + (lessonMinutes + settings.buffer_min) * 60_000;
      if (start < earliest) continue;
      if (busy.some(([from, to]) => from < blockedUntil && start < to)) continue;
      slots.push(new Date(start));
    }
  }
  return slots.sort((a, b) => a.getTime() - b.getTime());
}

export type TimeWindow = { from: number; to: number };

// The range of busy times needed to offer slots from now on: up to the end of
// the last bookable day plus the buffer, since a slot ending at 24:00 still
// blocks [24:00, 24:00 + buffer).
export function busyWindow(now: Date, settings: Pick<TutorSettings, 'buffer_min' | 'horizon_days'>): TimeWindow {
  const lastEnd = zonedToUtc(addDays(jerusalemDay(now), settings.horizon_days), 0).getTime();
  return { from: now.getTime(), to: lastEnd + settings.buffer_min * 60_000 };
}

// True when every booking that could block the slot lies in the loaded window.
export function slotCovered(slot: Date, lessonMinutes: number, bufferMin: number, loaded: TimeWindow): boolean {
  const start = slot.getTime();
  return start >= loaded.from && start + (lessonMinutes + bufferMin) * 60_000 <= loaded.to;
}

// Hours [first, last) shown on the week grid: 08-22 by default, widened to fit
// every lesson (migrated v1 lessons may start before 08:00 or run past 22:00).
export function gridHours(lessons: readonly { startMin: number; minutes: number }[]): { first: number; last: number } {
  let first = 8;
  let last = 22;
  for (const l of lessons) {
    first = Math.min(first, Math.floor(l.startMin / 60));
    last = Math.max(last, Math.ceil((l.startMin + l.minutes) / 60));
  }
  return { first, last };
}

export function canStudentCancel(startsAt: string, cancelWindowHours: number, now: Date): boolean {
  return now.getTime() < Date.parse(startsAt) - cancelWindowHours * 3_600_000;
}

export function canReview(
  booking: { status: BookingStatus; ends_at: string },
  alreadyReviewed: boolean,
  now: Date,
): boolean {
  return booking.status === 'confirmed' && Date.parse(booking.ends_at) < now.getTime() && !alreadyReviewed;
}

// A review of the caller's family (my_reviews()).
export type MyReview = { id: string; student_profile_id: string; tutor_id: string; rating: number; body: string };

// Where the review form goes: the latest ended, confirmed lesson of each
// (student profile, tutor) pair, keyed by booking id. `existing` is that
// profile's review of the tutor (edit) or null (new review).
export type ReviewTarget = { studentProfileId: string; tutorId: string; existing: MyReview | null };

export function reviewTargets(
  bookings: readonly {
    id: string;
    status: BookingStatus;
    ends_at: string;
    tutor_id: string | null;
    student_profile_id: string | null;
  }[],
  myReviews: readonly MyReview[],
  now: Date,
): Map<string, ReviewTarget> {
  const out = new Map<string, ReviewTarget>();
  const seen = new Set<string>();
  const latestFirst = [...bookings].sort((a, b) => Date.parse(b.ends_at) - Date.parse(a.ends_at));
  for (const b of latestFirst) {
    if (!b.tutor_id || !b.student_profile_id || !canReview(b, false, now)) continue;
    const pair = `${b.student_profile_id}|${b.tutor_id}`;
    if (seen.has(pair)) continue;
    seen.add(pair);
    const existing =
      myReviews.find((r) => r.student_profile_id === b.student_profile_id && r.tutor_id === b.tutor_id) ?? null;
    out.set(b.id, { studentProfileId: b.student_profile_id, tutorId: b.tutor_id, existing });
  }
  return out;
}

const DEFAULT_REVIEWER = 'ללא שם';

// The reviewer as shown: the first word of the name snapshot, else the stored
// anonymous placeholder (the server stores the same, see review_first_name).
export function reviewerName(name: string | null | undefined): string {
  const first = name?.trim().split(/\s+/)[0];
  const full = name?.trim();
  if (!first || full === ANONYMOUS_STUDENT_NAME || full === DEFAULT_REVIEWER) return DEFAULT_REVIEWER;
  return first;
}

// Search sort ---------------------------------------------------------------------

// Public per-tutor aggregates (tutor_stats()).
export type TutorStats = {
  tutor_id: string;
  review_count: number;
  rating_avg: number | null;
  completed_lessons: number;
  students: number;
  next_free_at: string | null;
};

export type TutorSort = 'recommended' | 'price_asc' | 'price_desc' | 'rating' | 'popular' | 'nearest' | 'earliest';

// In the order the sort sheet lists them.
export const SORT_LABELS: Record<TutorSort, string> = {
  recommended: 'מומלצים',
  price_asc: 'מחיר: זול ליקר',
  price_desc: 'מחיר: יקר לזול',
  rating: 'דירוג',
  popular: 'הכי פופולרי',
  nearest: 'הכי קרוב',
  earliest: 'פנוי הכי מוקדם',
};

// Bayesian rating: (C·m + Σratings) / (C + n) with C = 3 prior reviews of
// m = 4.0, so a tutor with few reviews is pulled toward 4.0.
const PRIOR_REVIEWS = 3;
const PRIOR_RATING = 4;

export function bayesRating(stats: Pick<TutorStats, 'review_count' | 'rating_avg'> | undefined): number {
  const n = stats?.review_count ?? 0;
  const sum = n > 0 ? (stats?.rating_avg ?? 0) * n : 0;
  return (PRIOR_REVIEWS * PRIOR_RATING + sum) / (PRIOR_REVIEWS + n);
}

const DAY_MS = 86_400_000;

// "מומלצים": 0.6·(bayes − 1)/4 + 0.25·min(1, ln(1 + lessons)/ln 51)
// + 0.15 when the tutor has a free slot within 7 days. Range 0..1.
export function recommendScore(stats: TutorStats | undefined, now: Date): number {
  const rating = (bayesRating(stats) - 1) / 4;
  const lessons = Math.min(1, Math.log(1 + (stats?.completed_lessons ?? 0)) / Math.log(51));
  const next = stats?.next_free_at ? Date.parse(stats.next_free_at) : NaN;
  const soon = next - now.getTime() <= 7 * DAY_MS ? 1 : 0;
  return 0.6 * rating + 0.25 * lessons + 0.15 * soon;
}

// Ascending with null (unknown) last.
function nullsLast(a: number | null, b: number | null): number {
  if (a === null || b === null) return (a === null ? 1 : 0) - (b === null ? 1 : 0);
  return a - b;
}

const MIN_RATED_REVIEWS = 3;

// Sorts a copy; ties keep the input (server, newest first) order. `distanceKm`
// gives a tutor's distance from the student's locality, null when unknown or
// online-only; without it "הכי קרוב" falls back to "מומלצים".
export function sortTutors<T extends Pick<Tutor, 'id' | 'price_ils'>>(
  tutors: readonly T[],
  sort: TutorSort,
  stats: ReadonlyMap<string, TutorStats>,
  now: Date,
  distanceKm?: (t: T) => number | null,
): T[] {
  const of = (t: T) => stats.get(t.id);
  const by = (cmp: (a: T, b: T) => number) => [...tutors].sort(cmp);
  switch (sort) {
    case 'price_asc':
      return by((a, b) => nullsLast(a.price_ils, b.price_ils));
    case 'price_desc':
      return by((a, b) => nullsLast(a.price_ils === null ? null : -a.price_ils, b.price_ils === null ? null : -b.price_ils));
    case 'rating':
      return by((a, b) => {
        const sa = of(a);
        const sb = of(b);
        const na = sa?.review_count ?? 0;
        const nb = sb?.review_count ?? 0;
        const ratedA = na >= MIN_RATED_REVIEWS;
        const ratedB = nb >= MIN_RATED_REVIEWS;
        if (ratedA !== ratedB) return ratedA ? -1 : 1;
        if (ratedA) return (sb?.rating_avg ?? 0) - (sa?.rating_avg ?? 0) || nb - na;
        return nb - na;
      });
    case 'popular':
      return by(
        (a, b) =>
          (of(b)?.students ?? 0) - (of(a)?.students ?? 0) ||
          (of(b)?.completed_lessons ?? 0) - (of(a)?.completed_lessons ?? 0),
      );
    case 'nearest':
      if (distanceKm) return by((a, b) => nullsLast(distanceKm(a), distanceKm(b)));
      break;
    case 'earliest':
      return by((a, b) => {
        const na = of(a)?.next_free_at;
        const nb = of(b)?.next_free_at;
        return nullsLast(na ? Date.parse(na) : null, nb ? Date.parse(nb) : null);
      });
  }
  const score = new Map(tutors.map((t) => [t.id, recommendScore(of(t), now)]));
  return by((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0));
}

// Mean rating rounded to one decimal, or null with no ratings.
export function averageRating(ratings: readonly number[]): number | null {
  if (ratings.length === 0) return null;
  return Math.round((ratings.reduce((sum, r) => sum + r, 0) / ratings.length) * 10) / 10;
}

// A Hebrew count: `one` for exactly one, otherwise `many` with '#' replaced by n
// ("ביקורת אחת", "3 ביקורות").
export function countLabel(n: number, one: string, many: string): string {
  return n === 1 ? one : many.replace('#', String(n));
}

// The public link to a tutor page; works on static hosting (query param, no dynamic segment).
export function tutorShareUrl(origin: string, baseUrl: string, tutorId: string): string {
  return `${origin}${baseUrl}/tutor?id=${encodeURIComponent(tutorId)}`;
}

// Lessons after booking -------------------------------------------------------

export type PaidVia = 'bit' | 'paybox';
export const PAID_VIA_LABEL: Record<PaidVia, string> = { bit: 'שולם ב-Bit', paybox: 'שולם ב-PayBox' };

// Tutor-only end-of-lesson mark. Cash and no-show are not written to paid_via,
// so the family keeps seeing only Bit and PayBox.
export type LessonMark = PaidVia | 'cash' | 'no_show';
export const LESSON_MARK_LABEL: Record<LessonMark, string> = {
  cash: 'שולם במזומן',
  bit: 'שולם ב-Bit',
  paybox: 'שולם ב-PayBox',
  no_show: 'לא הגיע',
};

// The chip the tutor last chose. A booking marked before lesson marks existed
// has only paid_via.
export function shownLessonMark(paidVia: PaidVia | null, mark: LessonMark | null): LessonMark | null {
  return mark ?? paidVia;
}

// Upcoming confirmed lessons keep the payment chips. A lesson that has ended
// can also be marked cash or no-show; unmarked stays the default.
export function lessonMarkChoices(ended: boolean): { value: LessonMark | null; label: string }[] {
  if (!ended) {
    return [
      { value: null, label: 'לא שולם' },
      { value: 'bit', label: LESSON_MARK_LABEL.bit },
      { value: 'paybox', label: LESSON_MARK_LABEL.paybox },
    ];
  }
  return [
    { value: null, label: 'לא סומן' },
    { value: 'cash', label: LESSON_MARK_LABEL.cash },
    { value: 'bit', label: LESSON_MARK_LABEL.bit },
    { value: 'paybox', label: LESSON_MARK_LABEL.paybox },
    { value: 'no_show', label: LESSON_MARK_LABEL.no_show },
  ];
}

// The payment line on a lesson card: only a confirmed lesson counts as paid
// (a cancelled booking keeps the paid_via it had while confirmed). Cash and
// no-show are not on this line; they stay on the tutor's mark.
export function paidLabel(status: BookingStatus, paidVia: PaidVia | null): string | null {
  return status === 'confirmed' && paidVia ? PAID_VIA_LABEL[paidVia] : null;
}

export type TutorReadinessFlags = { lessonTypes: boolean; hours: boolean };

// Hebrew labels for the admin pending-tutor readiness chips.
export function canApproveTutor(flags: TutorReadinessFlags): boolean {
  return flags.lessonTypes && flags.hours;
}

export function tutorReadinessLabels(flags: TutorReadinessFlags): {
  lessonTypes: string;
  hours: string;
  approveHint: string | null;
} {
  let approveHint: string | null = null;
  if (!flags.lessonTypes && !flags.hours) approveHint = 'לא ניתן לאשר עד שיוספו סוג שיעור ושעות פעילות';
  else if (!flags.lessonTypes) approveHint = 'לא ניתן לאשר עד שיוסף סוג שיעור';
  else if (!flags.hours) approveHint = 'לא ניתן לאשר עד שיוספו שעות פעילות';
  return {
    lessonTypes: flags.lessonTypes ? 'סוגי שיעורים ✓' : 'חסרים סוגי שיעורים',
    hours: flags.hours ? 'שעות פעילות ✓' : 'חסרות שעות פעילות',
    approveHint,
  };
}

// Admin actions: a write, then a list reload. A failed reload must not be
// reported as a failed write (the status did change).
export async function updateThenReload<T>(
  update: () => Promise<void>,
  reload: () => Promise<T>,
): Promise<{ kind: 'ok'; data: T } | { kind: 'update_failed'; error: unknown } | { kind: 'reload_failed' }> {
  try {
    await update();
  } catch (error) {
    return { kind: 'update_failed', error };
  }
  try {
    return { kind: 'ok', data: await reload() };
  } catch {
    return { kind: 'reload_failed' };
  }
}

// The server leaves an approved tutor out of search until it has both a lesson
// type and weekly hours (tutor_is_listable, migration 0046).
export function hiddenFromSearch(status: TutorStatus, flags: TutorReadinessFlags): boolean {
  return status === 'approved' && !(flags.lessonTypes && flags.hours);
}

// The dashboard's one-time setup link to the availability tab, shown only
// while lesson types or weekly hours are missing; null once both exist.
export function availabilitySetupTitle(flags: TutorReadinessFlags): string | null {
  if (flags.lessonTypes && flags.hours) return null;
  if (flags.lessonTypes) return 'עוד לא הגדרת שעות פעילות';
  if (flags.hours) return 'עוד לא הגדרת סוגי שיעורים ומחירים';
  return 'עוד לא הגדרת סוגי שיעורים ושעות';
}

/** Hint under the tutor dashboard share-profile card. */
export function shareProfileLinkHint(status: TutorStatus, hidden: boolean): string {
  if (status === 'approved' && hidden) {
    return 'הקישור מוביל לפרופיל שלך. קביעת שיעור תתאפשר אחרי שהפרופיל יוצג בחיפוש.';
  }
  if (status === 'approved') {
    return 'תלמידים שמקבלים את הקישור יכולים לקבוע שיעור איתך';
  }
  return 'הקישור יעבוד אחרי שהפרופיל יאושר.';
}

export const REMINDER_HOURS = 24;

type Lesson = { status: BookingStatus; starts_at: string; ends_at: string };

// The earliest confirmed lesson that is in progress or starts within
// REMINDER_HOURS of now; bookings are in any order.
export function upcomingReminder<T extends Lesson>(bookings: readonly T[], now: Date): T | null {
  const t = now.getTime();
  let next: T | null = null;
  for (const b of bookings) {
    if (b.status !== 'confirmed' || Date.parse(b.ends_at) <= t) continue;
    if (Date.parse(b.starts_at) - t > REMINDER_HOURS * 3_600_000) continue;
    if (!next || Date.parse(b.starts_at) < Date.parse(next.starts_at)) next = b;
  }
  return next;
}

// A tutor's past lessons, newest first: every lesson that has ended, plus
// declined or cancelled ones.
export function lessonHistory<T extends Lesson>(bookings: readonly T[], now: Date): T[] {
  return bookings
    .filter((b) => !ACTIVE_STATUSES.includes(b.status) || Date.parse(b.ends_at) <= now.getTime())
    .sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at));
}

const monthTitleFormat = new Intl.DateTimeFormat('he-IL', {
  timeZone: TIME_ZONE,
  month: 'long',
  year: 'numeric',
});

// "דצמבר 2026" for an Israel "YYYY-MM". Noon on the 15th stays inside that month.
export function formatMonthTitle(month: string): string {
  return monthTitleFormat.format(zonedToUtc(`${month}-15`, 12 * 60));
}

// "YYYY-MM" of an instant in Israel.
export function israelMonth(now: Date): string {
  return jerusalemDay(now).slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
}

// First and last Israel calendar day of a "YYYY-MM" month.
export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${pad(last)}` };
}

// One line under the month totals when some counted lessons have not ended,
// so the shekel gap is not read as "forgot to mark".
export function openLessonsNote(n: number): string | null {
  if (n <= 0) return null;
  if (n === 1) return 'שיעור אחד עדיין לא נגמר';
  return `${n} שיעורים עדיין לא נגמרו`;
}

export type MonthStatsBooking = {
  id: string;
  status: BookingStatus;
  starts_at: string;
  ends_at: string;
  student_profile_id: string | null;
  student_name: string;
  lesson_type_id: string | null;
  cancel_reason: string | null;
  paid_via: PaidVia | null;
};

// A regular lesson already expanded onto its actual start (after a move).
// `day` is the series occurrence key, which is what lesson marks use.
export type MonthStatsOccurrence = {
  seriesId: string;
  studentId: string;
  studentName: string;
  day: string;
  start: string;
  end: string;
  cancelled: boolean;
  lessonTypeId: string | null;
};

export type UnmarkedMonthLesson = {
  key: string;
  kind: 'booking' | 'regular';
  studentName: string;
  startsAt: string;
  endsAt: string;
  priceIls: number | null;
  bookingId: string | null;
  seriesId: string | null;
  day: string | null;
};

export type TutorMonthStats = {
  lessons: number;
  students: number;
  noShows: number;
  cancellations: number;
  // Sum of lesson-type prices for counted lessons. Missing types stay out
  // (unpriced) instead of adding zero. No-shows and cancellations stay out.
  expectedIls: number;
  paidIls: number;
  unpriced: number;
  // Counted lessons that have not ended yet (still in the lesson total).
  openLessons: number;
  unmarked: UnmarkedMonthLesson[];
};

export type MonthStatsInput = {
  bookings: readonly MonthStatsBooking[];
  occurrences: readonly MonthStatsOccurrence[];
  bookingMarks: ReadonlyMap<string, LessonMark>;
  lessonMarks: ReadonlyMap<string, LessonMark>;
  prices: ReadonlyMap<string, number>;
};

function inIsraelMonth(instant: string, month: string): boolean {
  return jerusalemDay(new Date(instant)).slice(0, 7) === month;
}

function inIsraelSpan(instant: string, from: string, to: string): boolean {
  const day = jerusalemDay(new Date(instant));
  return day >= from && day <= to;
}

// Null when the lesson has no type, or the type is no longer on the tutor.
// Zero is a real (free) price.
function lessonPrice(typeId: string | null, prices: ReadonlyMap<string, number>): number | null {
  if (typeId === null || !prices.has(typeId)) return null;
  return prices.get(typeId) ?? null;
}

function isPaidMark(mark: LessonMark | null): boolean {
  return mark === 'cash' || mark === 'bit' || mark === 'paybox';
}

// App bookings and regular lessons in one Israel month.
// A lesson is a confirmed booking, or a regular occurrence that was not
// cancelled, and that was not marked as a no-show. A rescheduled booking is
// the old row of a move: the replacement is the lesson, so the old row is
// neither a lesson nor a cancellation. Days off never become occurrences.
// Students are app profiles and regular students counted apart (they are not
// linked). A lesson with no price is a lesson, and it does not enter the sum.
// `endedOnly` drops a lesson that has not ended yet (it is not counted and
// its price stays out). Cancellations and no-shows are unchanged.
function collectTutorStats(
  input: MonthStatsInput,
  include: (instant: string) => boolean,
  now: Date,
  endedOnly: boolean,
): TutorMonthStats {
  const students = new Set<string>();
  const unmarked: UnmarkedMonthLesson[] = [];
  let lessons = 0;
  let noShows = 0;
  let cancellations = 0;
  let expectedIls = 0;
  let paidIls = 0;
  let unpriced = 0;
  let openLessons = 0;
  const nowMs = now.getTime();

  const take = (row: {
    cancelled: boolean;
    rescheduled: boolean;
    mark: LessonMark | null;
    price: number | null;
    ended: boolean;
    studentKey: string | null;
    item: UnmarkedMonthLesson;
  }) => {
    if (row.rescheduled) return;
    if (endedOnly && !row.cancelled && row.mark !== 'no_show' && !row.ended) return;
    if (row.cancelled) {
      cancellations += 1;
      return;
    }
    if (row.mark === 'no_show') {
      noShows += 1;
      if (row.studentKey) students.add(row.studentKey);
      return;
    }
    lessons += 1;
    if (row.studentKey) students.add(row.studentKey);
    if (!row.ended) openLessons += 1;
    if (row.price === null) unpriced += 1;
    else {
      expectedIls += row.price;
      if (isPaidMark(row.mark)) paidIls += row.price;
    }
    if (row.ended && row.mark === null) unmarked.push(row.item);
  };

  for (const b of input.bookings) {
    if (!include(b.starts_at)) continue;
    if (b.status === 'pending' || b.status === 'declined') continue;
    const mark = shownLessonMark(b.paid_via, input.bookingMarks.get(b.id) ?? null);
    const price = lessonPrice(b.lesson_type_id, input.prices);
    take({
      cancelled: b.status === 'cancelled',
      rescheduled: b.status === 'cancelled' && b.cancel_reason === 'rescheduled',
      mark,
      price,
      ended: Date.parse(b.ends_at) <= nowMs,
      studentKey: b.student_profile_id ? `p:${b.student_profile_id}` : null,
      item: {
        key: b.id,
        kind: 'booking',
        studentName: bookingStudentLabel(b.student_name),
        startsAt: b.starts_at,
        endsAt: b.ends_at,
        priceIls: price,
        bookingId: b.id,
        seriesId: null,
        day: null,
      },
    });
  }

  for (const o of input.occurrences) {
    if (!include(o.start)) continue;
    const mark = input.lessonMarks.get(`${o.seriesId}|${o.day}`) ?? null;
    const price = lessonPrice(o.lessonTypeId, input.prices);
    const name = o.studentName.trim();
    take({
      cancelled: o.cancelled,
      rescheduled: false,
      mark,
      price,
      ended: Date.parse(o.end) <= nowMs,
      studentKey: `r:${o.studentId}`,
      item: {
        key: `${o.seriesId}|${o.day}`,
        kind: 'regular',
        studentName: name || ANONYMOUS_STUDENT_LABEL,
        startsAt: o.start,
        endsAt: o.end,
        priceIls: price,
        bookingId: null,
        seriesId: o.seriesId,
        day: o.day,
      },
    });
  }

  unmarked.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return {
    lessons,
    students: students.size,
    noShows,
    cancellations,
    expectedIls,
    paidIls,
    unpriced,
    openLessons,
    unmarked,
  };
}

export function tutorMonthStats(input: MonthStatsInput, month: string, now: Date): TutorMonthStats {
  return collectTutorStats(input, (instant) => inIsraelMonth(instant, month), now, false);
}

// The same totals over inclusive Israel days [from, to]. `endedOnly` is the
// past week: a lesson that has not finished is not income and not a lesson.
export function tutorSpanStats(
  input: MonthStatsInput,
  from: string,
  to: string,
  now: Date,
  endedOnly = false,
): TutorMonthStats {
  return collectTutorStats(input, (instant) => inIsraelSpan(instant, from, to), now, endedOnly);
}

export const DELETED_TUTOR_LABEL = 'החשבון של בעל המקצוע נמחק';
// Stored by the database for unnamed or anonymized students; shown as 'ללא שם'.
export const ANONYMOUS_STUDENT_NAME = 'תלמיד/ה';
export const ANONYMOUS_STUDENT_LABEL = 'ללא שם';
// Shown to a pro on a request that has no real name yet. Approval stays closed.
export const PENDING_NAME_LABEL = 'ממתין לשם';
export const ACCOUNT_NAME_MAX = 60;
// A phone sign-up from this session still has to give a name. Older accounts
// are not stopped on the way in.
export const SIGNUP_NAME_WINDOW_MS = 15 * 60 * 1000;

export function isPlaceholderName(name: string | null | undefined): boolean {
  const trimmed = (name ?? '').trim();
  return trimmed.length === 0 || trimmed === ANONYMOUS_STUDENT_NAME || trimmed === ANONYMOUS_STUDENT_LABEL;
}

export function canApproveStudent(name: string | null | undefined): boolean {
  return !isPlaceholderName(name);
}

// Under a request the pro cannot approve yet, so the missing button is explained.
// The name is a snapshot of the booking, so the way forward is a new request.
export const PENDING_NAME_HINT = 'אי אפשר לאשר בקשה בלי שם. אפשר לדחות, והלקוח יוכל להזמין שוב אחרי שימלא שם.';

export function isFreshSignup(createdAt: string | null | undefined, now: number): boolean {
  const created = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(created)) return false;
  const age = now - created;
  return age >= -60_000 && age < SIGNUP_NAME_WINDOW_MS;
}

const PRO_JOIN_PATHS = ['/become-pro', '/become-tutor'];

// Under the sign-up name: a pro joining gives the name clients will see.
export function signupNameHint(pathname: string): string {
  return PRO_JOIN_PATHS.includes(pathname)
    ? 'השם שיופיע ללקוחות בפרופיל שלך. אפשר לשנות אותו אחר כך.'
    : 'כך יופיע השם בשיעורים ובפנייה לבעל המקצוע.';
}

export function accountNameError(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > ACCOUNT_NAME_MAX || isPlaceholderName(trimmed)) return 'יש להזין שם';
  return null;
}

// A parent alone, with one student profile: booking for themselves.
// The name the person entered, for the profile screen. A placeholder is not a name.
export function accountDisplayName(
  family: { me: { name: string } | null; profiles: readonly { name: string }[] } | null | undefined,
): string | null {
  if (!family) return null;
  const mine = family.me?.name.trim() ?? '';
  if (!isPlaceholderName(mine)) return mine;
  if (family.profiles.length === 1) {
    const student = family.profiles[0].name.trim();
    if (!isPlaceholderName(student)) return student;
  }
  return null;
}

export function isSoloSelfFamily(family: {
  members: readonly { role: string }[];
  profiles: readonly unknown[];
}): boolean {
  return family.members.length === 1 && family.members[0]?.role === 'parent' && family.profiles.length === 1;
}

// Active students whose card has PUNCH_LOW_REMAINING or fewer meetings left.
// Former students stay on their own card and off the month list.
export function lowPunchCards(
  students: readonly {
    id: string;
    name: string;
    active: boolean;
    punch_size: number | null;
    punch_remaining: number | null;
  }[],
): LowPunch[] {
  const rows: LowPunch[] = [];
  for (const s of students) {
    if (!s.active) continue;
    const punch = punchPair(s.punch_size, s.punch_remaining);
    if (!punch || punch.remaining > PUNCH_LOW_REMAINING) continue;
    rows.push({
      studentId: s.id,
      name: s.name.trim() || ANONYMOUS_STUDENT_LABEL,
      size: punch.size,
      remaining: punch.remaining,
    });
  }
  rows.sort(
    (a, b) => a.remaining - b.remaining || a.name.localeCompare(b.name, 'he') || (a.studentId < b.studentId ? -1 : 1),
  );
  return rows;
}

// A student profile or member name as shown; the stored placeholder becomes a neutral label.
export function studentDisplayName(name: string): string {
  const trimmed = name.trim();
  return trimmed === ANONYMOUS_STUDENT_NAME || trimmed === ANONYMOUS_STUDENT_LABEL ? ANONYMOUS_STUDENT_LABEL : name;
}

/** Deleted tutor (nullable FK); hidden/unlisted tutors keep tutor_id and must not show this. */
export function showDeletedTutorLabel(tutorId: string | null): boolean {
  return tutorId == null;
}

export function deleteAccountConfirmOk(text: string): boolean {
  return text === 'מחק';
}

// The booking's student name for use inside a sentence; '' when the name is
// missing or the stored anonymous placeholder (drop the "עם ..." part then).
export function bookingStudentName(name: string): string {
  const trimmed = name.trim();
  return trimmed === ANONYMOUS_STUDENT_NAME || trimmed === ANONYMOUS_STUDENT_LABEL ? '' : trimmed;
}

// Standalone display label; 'ללא שם' when the name is missing or the stored anonymous placeholder.
export function bookingStudentLabel(name: string): string {
  return bookingStudentName(name) || ANONYMOUS_STUDENT_LABEL;
}

// Family leave/remove guards; `members` is what RLS shows the caller (a child
// sees itself and the parents, so a second login is always visible). The
// server refuses the family's only login with 'only member'.
type FamilyLogin = { user_id: string; family_id: string; role: 'parent' | 'child' };

export function canLeaveFamily(members: readonly Pick<FamilyLogin, 'user_id' | 'family_id'>[]): boolean {
  return members.length > 1;
}

// Only a parent may remove another login of its own family; a child login
// never removes anyone (it may still leave). The server enforces the same.
export function canRemoveMember(me: FamilyLogin, target: FamilyLogin, members: readonly FamilyLogin[]): boolean {
  return (
    me.role === 'parent' &&
    target.user_id !== me.user_id &&
    target.family_id === me.family_id &&
    canLeaveFamily(members)
  );
}

// Short profile links: the 16 bytes of the tutor's UUID as 22 base64url
// characters, served by the static /t route.
const B64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Query-string ids: anything else is "not found" without asking the server
// (Postgres rejects a malformed uuid with an error, not an empty result).
export function isUuid(value: string): boolean {
  return UUID_RE.test(value.toLowerCase());
}

export function shortTutorId(uuid: string): string {
  const hex = uuid.toLowerCase().replace(/-/g, '');
  // 128 bits plus 4 zero bits = 132 bits = 33 hex digits = 22 six-bit groups;
  // every 3 hex digits (12 bits) give 2 characters.
  const padded = `${hex}0`;
  let out = '';
  for (let i = 0; i < padded.length; i += 3) {
    const n = parseInt(padded.slice(i, i + 3), 16);
    out += B64URL[n >> 6] + B64URL[n & 63];
  }
  return out;
}

// The tutor UUID of a short id (or of a plain UUID); null when malformed.
export function expandTutorId(input: string): string | null {
  const value = input.trim();
  if (UUID_RE.test(value.toLowerCase())) return value.toLowerCase();
  if (!/^[A-Za-z0-9_-]{22}$/.test(value)) return null;
  let hex = '';
  for (let i = 0; i < 22; i += 2) {
    const n = (B64URL.indexOf(value[i]) << 6) | B64URL.indexOf(value[i + 1]);
    hex += n.toString(16).padStart(3, '0');
  }
  // The last 4 of the 132 bits (the 33rd hex digit) are padding and must be zero.
  if (hex[32] !== '0') return null;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function shortTutorUrl(origin: string, baseUrl: string, tutorId: string): string {
  return `${origin}${baseUrl}/t?id=${shortTutorId(tutorId)}`;
}

// Regular students (migration 0052) ------------------------------------------
// A tutor's private list of students from outside Mifgash, each with weekly
// lessons (series). Occurrences are computed, not stored; an entry records a
// touched occurrence (cancelled, moved or noted).

export type TutorStudent = {
  id: string;
  tutor_id: string;
  name: string;
  phone: string | null;
  parent_name: string;
  parent_phone: string | null;
  active: boolean;
  created_at: string;
  // Private punch counter. Both null, or a valid pair. Manual only.
  punch_size: number | null;
  punch_remaining: number | null;
};

export type LessonSeries = {
  id: string;
  tutor_id: string;
  tutor_student_id: string;
  weekday: number;
  start_min: number;
  minutes: number;
  lesson_type_id: string | null;
  first_day: string;
  last_day: string | null;
};

export type LessonEntry = {
  id: string;
  series_id: string;
  occurrence_day: string;
  cancelled: boolean;
  moved_to: string | null;
  note: string;
};

// One lesson of a series. `day` is the scheduled day (the key of its entry);
// start and end are the actual times, after a move.
export type Occurrence = {
  seriesId: string;
  studentId: string;
  day: string;
  start: string;
  end: string;
  minutes: number;
  cancelled: boolean;
  moved: boolean;
  note: string;
};

export const STUDENT_NAME_MAX = 60;
export const LESSON_NOTE_MAX = 500;

export type TutorStudentInput = { name: string; phone: string; parent_name: string; parent_phone: string };
export type TutorStudentFields = Pick<TutorStudent, 'name' | 'phone' | 'parent_name' | 'parent_phone'>;

// Validates and normalizes the student form; phones are optional Israeli mobiles.
export function tutorStudentError(
  input: TutorStudentInput,
): { fields: TutorStudentFields } | { error: string; field: keyof TutorStudentInput } {
  const name = input.name.trim();
  if (!name) return { error: 'יש להזין שם', field: 'name' };
  if (name.length > STUDENT_NAME_MAX) return { error: `השם ארוך מדי (עד ${STUDENT_NAME_MAX} תווים)`, field: 'name' };
  const parentName = input.parent_name.trim();
  if (parentName.length > STUDENT_NAME_MAX) {
    return { error: `השם ארוך מדי (עד ${STUDENT_NAME_MAX} תווים)`, field: 'parent_name' };
  }
  const phones: { phone: string | null; parent_phone: string | null } = { phone: null, parent_phone: null };
  for (const field of ['phone', 'parent_phone'] as const) {
    const raw = input[field].trim();
    if (!raw) continue;
    const result = normalizeIsraeliPhone(raw);
    if ('error' in result) return { error: result.error, field };
    phones[field] = result.phone;
  }
  return { fields: { name, parent_name: parentName, ...phones } };
}

function occurrenceAt(s: LessonSeries, day: string, start: Date, entry: LessonEntry | undefined): Occurrence {
  return {
    seriesId: s.id,
    studentId: s.tutor_student_id,
    day,
    start: start.toISOString(),
    end: new Date(start.getTime() + s.minutes * 60_000).toISOString(),
    minutes: s.minutes,
    cancelled: entry?.cancelled ?? false,
    moved: !!entry?.moved_to,
    note: entry?.note ?? '',
  };
}

function inSeries(s: LessonSeries, day: string): boolean {
  return day >= s.first_day && (s.last_day === null || day <= s.last_day) && weekdayOf(day) === s.weekday;
}

// The lessons of `series` whose actual local day lies in [from, to], sorted by
// start: regular occurrences (skipping days off, cancelled ones included with
// `cancelled`), and moved ones by the day they moved to. Mirrors
// public.tutor_series_occurrences, which leaves the cancelled ones out.
export function expandSeries(
  series: readonly LessonSeries[],
  entries: readonly LessonEntry[],
  timeOff: readonly Pick<TimeOff, 'first_day' | 'last_day'>[],
  from: string,
  to: string,
): Occurrence[] {
  const entryOf = new Map(entries.map((e) => [`${e.series_id}|${e.occurrence_day}`, e]));
  const out: Occurrence[] = [];
  for (const s of series) {
    const first = s.first_day > from ? s.first_day : from;
    const last = s.last_day !== null && s.last_day < to ? s.last_day : to;
    for (let day = first; day <= last; day = addDays(day, 1)) {
      if (weekdayOf(day) !== s.weekday) continue;
      if (timeOff.some((t) => t.first_day <= day && day <= t.last_day)) continue;
      const entry = entryOf.get(`${s.id}|${day}`);
      if (entry?.moved_to) continue;
      out.push(occurrenceAt(s, day, zonedToUtc(day, s.start_min), entry));
    }
    for (const e of entries) {
      if (e.series_id !== s.id || !e.moved_to || !inSeries(s, e.occurrence_day)) continue;
      const movedDay = jerusalemDay(new Date(e.moved_to));
      if (movedDay < from || movedDay > to) continue;
      out.push(occurrenceAt(s, e.occurrence_day, new Date(e.moved_to), e));
    }
  }
  return out.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

// The busy range of an occurrence: [start, end + buffer), like bookings.blocked.
export function occurrenceBlocked(o: Pick<Occurrence, 'start' | 'end'>, bufferMin: number): BusyRange {
  return { start: o.start, end: new Date(Date.parse(o.end) + bufferMin * 60_000).toISOString() };
}

// The busy ranges a lesson at `start` for `minutes` (plus the buffer) would overlap.
export function occurrenceConflicts(
  candidate: { start: string; minutes: number },
  bufferMin: number,
  busy: readonly BusyRange[],
): BusyRange[] {
  const from = Date.parse(candidate.start);
  const to = from + (candidate.minutes + bufferMin) * 60_000;
  return busy.filter(
    (b) => (!b.status || ACTIVE_STATUSES.includes(b.status)) && Date.parse(b.start) < to && from < Date.parse(b.end),
  );
}

// True when a lesson on `weekday` from startMin for `minutes` is not inside
// one weekly range (allowed, with a warning).
export function outsideHours(
  weekday: number,
  startMin: number,
  minutes: number,
  rules: readonly Pick<AvailabilityRule, 'weekday' | 'start_min' | 'end_min'>[],
): boolean {
  return !rules.some((r) => r.weekday === weekday && r.start_min <= startMin && startMin + minutes <= r.end_min);
}

const SERIES_FALLBACK_START_MIN = 16 * 60;

// Where a new weekly lesson starts: the earliest weekly range (Sunday first)
// that fits the lesson, else the earliest range, else Sunday 16:00.
export function defaultSeriesStart(
  rules: readonly Pick<AvailabilityRule, 'weekday' | 'start_min' | 'end_min'>[],
  minutes: number,
): { weekday: number; startMin: number } {
  const sorted = [...rules].sort((a, b) => a.weekday - b.weekday || a.start_min - b.start_min);
  const first = sorted.find((r) => r.end_min - r.start_min >= minutes) ?? sorted[0];
  return first ? { weekday: first.weekday, startMin: first.start_min } : { weekday: 0, startMin: SERIES_FALLBACK_START_MIN };
}

// A student's lessons: upcoming ones soonest first, past ones newest first.
// Cancelled lessons stay in the lists, marked.
export function studentLessons(
  occurrences: readonly Occurrence[],
  now: Date,
): { upcoming: Occurrence[]; past: Occurrence[] } {
  const t = now.getTime();
  const sorted = [...occurrences].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return {
    upcoming: sorted.filter((o) => Date.parse(o.end) > t),
    past: sorted.filter((o) => Date.parse(o.end) <= t).reverse(),
  };
}

// last_day when a tutor ends a series now: today if today's lesson has
// started, else yesterday (so the lesson today is not kept by accident).
export function seriesEndDay(series: Pick<LessonSeries, 'weekday' | 'start_min'>, now: Date): string {
  const today = jerusalemDay(now);
  const started = weekdayOf(today) === series.weekday && now.getTime() >= zonedToUtc(today, series.start_min).getTime();
  return started ? today : addDays(today, -1);
}

// Series still running on or after `day`.
export function activeSeries<T extends Pick<LessonSeries, 'last_day'>>(series: readonly T[], day: string): T[] {
  return series.filter((s) => s.last_day === null || s.last_day >= day);
}

/** Server punch RPC error text -> Hebrew UI copy. The counter never charges. */
export function mapPunchError(message: string): string {
  if (/punch full/.test(message)) return 'הכרטיסייה מלאה.';
  if (/punch empty/.test(message)) return 'לא נשארו מפגשים להורדה.';
  if (/invalid punch/.test(message)) return 'מספר המפגשים לא תקין.';
  if (/only tutors/.test(message)) return 'רק מורים יכולים לעדכן כרטיסייה.';
  if (/no punch|punch exists|student not found/.test(message)) return 'הכרטיסייה לא עודכנה. כדאי לרענן.';
  return 'העדכון נכשל. נסו שוב.';
}

/** Server lesson RPC error text -> Hebrew UI copy. */
export function mapLessonError(message: string): string {
  if (/lesson conflict/.test(message)) return 'השיעור חופף לשיעור אחר או להזמנה. כדאי לבחור זמן אחר.';
  if (/only tutors/.test(message)) return 'רק מורים יכולים לעדכן שיעורים.';
  if (/series ended/.test(message)) return 'השיעור הקבוע כבר הסתיים.';
  if (/not found/.test(message)) return 'השיעור לא נמצא. כדאי לרענן את העמוד.';
  if (/invalid lesson|not an occurrence/.test(message)) return 'המועד שנבחר לא תקין.';
  return 'השמירה נכשלה. נסו שוב.';
}
