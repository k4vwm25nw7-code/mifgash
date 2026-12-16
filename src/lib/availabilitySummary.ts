import {
  daysBetween,
  formatPrice,
  formatTimeOfDay,
  WEEKDAYS,
  type AvailabilityRule,
  type LessonType,
  type TimeOff,
  type TutorSettings,
} from './domain.ts';

// One-line summaries for the collapsed sections of the availability screen.

const DAY_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'] as const;

// Times inside an LTR isolate, so bidi never swaps them in Hebrew text.
const timeRange = (r: Pick<AvailabilityRule, 'start_min' | 'end_min'>) =>
  `⁦${formatTimeOfDay(r.start_min)}–${formatTimeOfDay(r.end_min)}⁩`;

// Runs of consecutive weekdays (Sunday first) that share the same key.
function runs(keys: readonly string[]): { first: number; last: number; key: string }[] {
  const out: { first: number; last: number; key: string }[] = [];
  keys.forEach((key, day) => {
    const prev = out[out.length - 1];
    if (prev && prev.key === key && prev.last === day - 1) prev.last = day;
    else out.push({ first: day, last: day, key });
  });
  return out;
}

const letters = (first: number, last: number) =>
  first === last ? DAY_LETTERS[first] : `${DAY_LETTERS[first]}–${DAY_LETTERS[last]}`;

// "א׳–ה׳ 16:00–20:00 · שישי ושבת סגור".
export function weeklyHoursSummary(rules: readonly Pick<AvailabilityRule, 'weekday' | 'start_min' | 'end_min'>[]): string {
  if (rules.length === 0) return 'אין שעות פעילות';
  const keys = WEEKDAYS.map((_, day) =>
    rules
      .filter((r) => r.weekday === day)
      .sort((a, b) => a.start_min - b.start_min)
      .map(timeRange)
      .join(', '),
  );
  const open = runs(keys).filter((g) => g.key !== '');
  const parts = open.map((g) => `${letters(g.first, g.last)} ${g.key}`);
  const closed = WEEKDAYS.flatMap((_, day) => (keys[day] === '' ? [day] : []));
  if (closed.length === 1) parts.push(`${WEEKDAYS[closed[0]]} סגור`);
  else if (closed.length === 2) parts.push(`${WEEKDAYS[closed[0]]} ו${WEEKDAYS[closed[1]]} סגור`);
  else if (closed.length > 2) parts.push(`סגור ב-${closed.map((d) => DAY_LETTERS[d]).join(', ')}`);
  return parts.join(' · ');
}

// "4 סוגים · החל מ-₪100".
export function lessonTypesSummary(types: readonly Pick<LessonType, 'price_ils'>[]): string {
  if (types.length === 0) return 'אין עדיין סוגי שיעורים';
  const cheapest = Math.min(...types.map((t) => t.price_ils));
  if (types.length === 1) return `סוג אחד · ${formatPrice(cheapest)}`;
  return `${types.length} סוגים · ${cheapest === 0 ? 'כולל חינם' : `החל מ-${formatPrice(cheapest)}`}`;
}

// "אין ימי חופש" / "יום חופש אחד" / "5 ימי חופש", counting every listed day.
export function daysOffSummary(timeOff: readonly Pick<TimeOff, 'first_day' | 'last_day'>[]): string {
  const days = timeOff.reduce((sum, t) => sum + daysBetween(t.first_day, t.last_day) + 1, 0);
  if (days === 0) return 'אין ימי חופש';
  return days === 1 ? 'יום חופש אחד' : `${days} ימי חופש`;
}

// "אישור ידני · עד 30 ימים מראש · ביטול עד 24 שעות לפני".
export function bookingRulesSummary(s: Pick<TutorSettings, 'auto_confirm' | 'horizon_days' | 'cancel_window_hours'>): string {
  const approval = s.auto_confirm ? 'אישור אוטומטי' : 'אישור ידני';
  const horizon = s.horizon_days === 1 ? 'עד יום מראש' : `עד ${s.horizon_days} ימים מראש`;
  const cancel = s.cancel_window_hours === 0
    ? 'ביטול עד תחילת השיעור'
    : s.cancel_window_hours === 1
      ? 'ביטול עד שעה לפני'
      : `ביטול עד ${s.cancel_window_hours} שעות לפני`;
  return `${approval} · ${horizon} · ${cancel}`;
}

export type AvailabilitySection = 'hours' | 'types' | 'off' | 'rules';

const SECTIONS: readonly AvailabilitySection[] = ['hours', 'types', 'off', 'rules'];

// Sections open on arrival: the ones a deep link names (`?section=types` or
// `hours,types`), plus weekly hours and lesson types while they are empty,
// since a pro without them cannot be booked.
export function initialOpenSections(
  calendar: { rules: readonly unknown[]; lessonTypes: readonly unknown[] },
  linked: string | readonly string[] | undefined,
): Set<AvailabilitySection> {
  const named = (typeof linked === 'string' ? [linked] : linked ?? []).flatMap((v) => v.split(','));
  const open = new Set(SECTIONS.filter((s) => named.includes(s)));
  if (calendar.rules.length === 0) open.add('hours');
  if (calendar.lessonTypes.length === 0) open.add('types');
  return open;
}

export function toggleSection(
  open: ReadonlySet<AvailabilitySection>,
  key: AvailabilitySection,
): Set<AvailabilitySection> {
  const next = new Set(open);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}
