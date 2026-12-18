// Pure rules for the tutor cancellation email. Import-free so `node --test`
// and the Deno Edge Function both load it.

const TIME_ZONE = 'Asia/Jerusalem';

const dateFormat = new Intl.DateTimeFormat('he-IL', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const RLM = '\u200F';

export function rlmPlainText(text: string): string {
  return text.split('\n').map((line) => RLM + line).join('\n');
}

export function wrapRtlEmailHtml(inner: string): string {
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"></head>
<body dir="rtl" style="margin:0;padding:0">
<table role="presentation" width="100%" dir="rtl" style="direction:rtl;text-align:right;border-collapse:collapse">
<tr><td dir="rtl" style="direction:rtl;text-align:right;padding:16px;font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#111">
${inner}
</td></tr>
</table>
</body>
</html>`;
}

export function pRtl(content: string, align: 'right' | 'center' = 'right', extra = ''): string {
  const style =
    align === 'center'
      ? `direction:rtl;text-align:center${extra ? `;${extra}` : ''}`
      : `direction:rtl;text-align:right${extra ? `;${extra}` : ''}`;
  return `<p dir="rtl" style="${style}">${content}</p>`;
}

export type CancelReason = 'student_account_deleted' | 'student_cancelled' | 'tutor_cancelled';

export function buildCancelEmail({
  tutorName,
  startsAt,
  lessonName,
  cancelReason,
  studentName = '',
  dashboardUrl = '',
}: {
  tutorName: string;
  startsAt: string;
  lessonName: string;
  cancelReason: CancelReason;
  studentName?: string;
  dashboardUrl?: string;
}): { subject: string; text: string; html: string } {
  const date = dateFormat.format(new Date(startsAt));
  // LTR isolate so bidi never reorders the digits inside Hebrew text.
  const timeRaw = timeFormat.format(new Date(startsAt));
  const time = `⁦${timeRaw}⁩`;
  const timeHtml = `<bdi dir="ltr">${escapeHtml(timeRaw)}</bdi>`;
  const lesson = lessonName ? `השיעור "${lessonName}"` : 'השיעור';
  const when = `${lesson} ב${date} בשעה ${time}`;
  const whenHtml = `${lessonName ? `השיעור &quot;${escapeHtml(lessonName)}&quot;` : 'השיעור'} ב${escapeHtml(date)} בשעה ${timeHtml}`;
  // 'תלמיד/ה' is the stored anonymous placeholder.
  const trimmed = studentName.trim();
  const name = trimmed === 'תלמיד/ה' || trimmed === 'ללא שם' ? '' : trimmed;
  const reasonLine =
    cancelReason === 'tutor_cancelled'
      ? `${when} בוטל על ידי הנהלת Comen.`
      : cancelReason === 'student_account_deleted'
        ? `${when} בוטל, כי החשבון שהזמין אותו נמחק מ־Comen.`
        : name
          ? `${when} בוטל על ידי ${name}.`
          : `${when} בוטל בבקשה מצד מי שהזמין.`;
  const reasonHtml =
    cancelReason === 'tutor_cancelled'
      ? `${whenHtml} בוטל על ידי הנהלת Comen.`
      : cancelReason === 'student_account_deleted'
        ? `${whenHtml} בוטל, כי החשבון שהזמין אותו נמחק מ־Comen.`
        : name
          ? `${whenHtml} בוטל על ידי ${escapeHtml(name)}.`
          : `${whenHtml} בוטל בבקשה מצד מי שהזמין.`;
  const greeting = tutorName ? `שלום ${tutorName},` : 'שלום,';
  const greetingHtml = tutorName ? `שלום ${escapeHtml(tutorName)},` : 'שלום,';
  const subject =
    cancelReason === 'tutor_cancelled'
      ? 'שיעור בוטל על ידי הנהלת Comen'
      : `שיעור בוטל: ${date} בשעה ${time}`;
  const plainParts = [greeting, '', reasonLine, 'השעה פנויה שוב ביומן שלך.'];
  const htmlParts = [pRtl(greetingHtml), pRtl(reasonHtml), pRtl('השעה פנויה שוב ביומן שלך.')];
  if (cancelReason === 'tutor_cancelled' && dashboardUrl) {
    plainParts.push('', 'ללוח הניהול:', dashboardUrl);
    const btn =
      'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
      'text-decoration:none;border-radius:6px;font-weight:bold;';
    htmlParts.push(
      pRtl('ללוח הניהול:'),
      pCenter(`<a href="${escapeHtml(dashboardUrl)}" style="${btn}">ללוח הניהול</a>`),
    );
  }
  plainParts.push('', 'Comen');
  htmlParts.push(pRtl('Comen'));
  const plain = plainParts.join('\n');
  const html = wrapRtlEmailHtml(htmlParts.join('\n'));
  return {
    subject,
    text: rlmPlainText(plain),
    html,
  };
}

export function buildNewBookingEmail({
  tutorName,
  startsAt,
  lessonName,
  studentName,
  confirmed,
  dashboardUrl,
}: {
  tutorName: string;
  startsAt: string;
  lessonName: string;
  studentName: string;
  confirmed: boolean;
  dashboardUrl: string;
}): { subject: string; text: string; html: string } {
  const date = dateFormat.format(new Date(startsAt));
  const timeRaw = timeFormat.format(new Date(startsAt));
  const time = `⁦${timeRaw}⁩`;
  const timeHtml = `<bdi dir="ltr">${escapeHtml(timeRaw)}</bdi>`;
  const lesson = lessonName ? `השיעור "${lessonName}"` : 'השיעור';
  const when = `${lesson} ב${date} בשעה ${time}`;
  const whenHtml = `${lessonName ? `השיעור &quot;${escapeHtml(lessonName)}&quot;` : 'השיעור'} ב${escapeHtml(date)} בשעה ${timeHtml}`;
  const trimmed = studentName.trim();
  const name =
    trimmed === 'תלמיד/ה' || trimmed === 'ללא שם' || trimmed === '' ? '' : trimmed;
  const whoLine = confirmed
    ? name
      ? `נקבע שיעור חדש עם ${name}.`
      : 'נקבע שיעור חדש.'
    : name
      ? `התקבלה בקשה חדשה לשיעור מ${name}.`
      : 'התקבלה בקשה חדשה לשיעור.';
  const whoHtml = confirmed
    ? name
      ? `נקבע שיעור חדש עם ${escapeHtml(name)}.`
      : 'נקבע שיעור חדש.'
    : name
      ? `התקבלה בקשה חדשה לשיעור מ${escapeHtml(name)}.`
      : 'התקבלה בקשה חדשה לשיעור.';
  const pendingExtra = confirmed
    ? ''
    : ['נא לאשר או לדחות את הבקשה בלוח הניהול:', dashboardUrl].join('\n');
  const pendingExtraHtml = confirmed
    ? ''
    : `נא לאשר או לדחות את הבקשה בלוח הניהול:`;
  const greeting = tutorName ? `שלום ${tutorName},` : 'שלום,';
  const greetingHtml = tutorName ? `שלום ${escapeHtml(tutorName)},` : 'שלום,';
  const subject = confirmed ? 'שיעור חדש נקבע' : 'בקשה חדשה לשיעור';
  const plainParts = [greeting, '', whoLine, when];
  if (pendingExtra) plainParts.push('', pendingExtra);
  plainParts.push('', 'Comen');
  const plain = plainParts.join('\n');
  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const htmlParts = [pRtl(greetingHtml), pRtl(whoHtml), pRtl(whenHtml)];
  if (!confirmed) {
    htmlParts.push(
      pRtl(pendingExtraHtml),
      pCenter(`<a href="${escapeHtml(dashboardUrl)}" style="${btn}">ללוח הניהול</a>`),
    );
  }
  htmlParts.push(pRtl('Comen'));
  const html = wrapRtlEmailHtml(htmlParts.join('\n'));
  return { subject, text: rlmPlainText(plain), html };
}

// Throwaway test addresses and empty addresses never get mail.
export function deliverable(email: string | null | undefined): boolean {
  const address = (email ?? '').trim().toLowerCase();
  return address.includes('@') && !address.endsWith('@example.com');
}

export const PUBLIC_APP_BASE = 'https://mifgash-il.pages.dev';

/** The in-app weekly summary (src/app/weekly-summary.tsx). */
export const WEEKLY_SUMMARY_URL = `${PUBLIC_APP_BASE}/weekly-summary`;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// tutors.price_ils is the lowest price above 0, or 0 when every service is free
// (lesson_types_sync_price / startingPrice). A zero must not read as "החל מ-₪0".
export function newTutorPriceCopy(priceIls: number): { plain: string; html: string } {
  if (!(priceIls > 0)) {
    return { plain: 'ללא תשלום', html: 'ללא תשלום' };
  }
  return {
    plain: `החל מ-₪${priceIls} לשיעור`,
    html: `החל מ-<bdi dir="ltr">₪${priceIls}</bdi> לשיעור`,
  };
}

// tutors.gender is optional ('women' | 'men' | null). Other values stay off the mail.
const GENDER_NOTICE_LINE: Record<string, string> = {
  women: 'מגדר: אישה',
  men: 'מגדר: גבר',
};

export function genderNoticeLine(gender: string | null | undefined): string | null {
  if (!gender) return null;
  return GENDER_NOTICE_LINE[gender] ?? null;
}

export function buildNewTutorAlertEmail({
  tutorName,
  tutorId,
  subjects,
  priceIls,
  gender,
  unsubscribeUrl,
}: {
  tutorName: string;
  tutorId: string;
  subjects: string[];
  priceIls: number;
  gender?: string | null;
  unsubscribeUrl: string;
}): { subject: string; text: string; html: string } {
  const name = tutorName.trim();
  const subjectLine = subjects.length ? subjects.join(', ') : 'מקצועות שונים';
  const price = newTutorPriceCopy(priceIls);
  const genderLine = genderNoticeLine(gender);
  const profileUrl = `${PUBLIC_APP_BASE}/tutor?id=${encodeURIComponent(tutorId)}`;
  const subject = name ? `פרופיל בעל מקצוע חדש ב־Comen: ${name}` : 'פרופיל בעל מקצוע חדש ב־Comen';
  const plain = [
    'שלום,',
    '',
    name
      ? `פרופיל בעל מקצוע חדש שמתאים לסינון ששמרת: ${name} (${subjectLine}).`
      : `פרופיל בעל מקצוע חדש שמתאים לסינון ששמרת (${subjectLine}).`,
    price.plain,
    ...(genderLine ? [genderLine] : []),
    '',
    `פרופיל בעל המקצוע: ${profileUrl}`,
    '',
    `לביטול התראה זו: ${unsubscribeUrl}`,
    '',
    'Comen',
  ].join('\n');
  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const inner = [
    pRtl('שלום,'),
    pRtl(
      name
        ? `פרופיל בעל מקצוע חדש שמתאים לסינון ששמרת: <strong>${escapeHtml(name)}</strong> (${escapeHtml(subjectLine)}).`
        : `פרופיל בעל מקצוע חדש שמתאים לסינון ששמרת (${escapeHtml(subjectLine)}).`,
    ),
    pRtl(price.html),
    ...(genderLine ? [pRtl(escapeHtml(genderLine))] : []),
    pCenter(`<a href="${escapeHtml(profileUrl)}" style="${btn}">לפרופיל בעל המקצוע</a>`),
    pRtl(`<a href="${escapeHtml(unsubscribeUrl)}" style="font-size:14px;color:#555">ביטול התראה זו</a>`),
    pRtl('Comen'),
  ].join('\n');
  const html = wrapRtlEmailHtml(inner);
  return { subject, text: rlmPlainText(plain), html };
}

function pCenter(content: string): string {
  return pRtl(content, 'center');
}

export type FamilyBookingKind =
  | 'confirmed'
  | 'declined'
  | 'tutor_cancelled'
  | 'tutor_rescheduled'
  | 'tutor_account_deleted'
  | 'auto_declined';

const FAMILY_SUBJECTS: Record<FamilyBookingKind, string> = {
  confirmed: 'השיעור אושר',
  declined: 'הבקשה לשיעור לא אושרה',
  tutor_cancelled: 'השיעור בוטל',
  tutor_rescheduled: 'השיעור הועבר',
  tutor_account_deleted: 'השיעור בוטל',
  auto_declined: 'בקשת השיעור לא אושרה בזמן',
};

function formatTimeRangeIso(startIso: string, endIso: string): { plain: string; html: string } {
  const startRaw = timeFormat.format(new Date(startIso));
  const endRaw = timeFormat.format(new Date(endIso));
  return {
    plain: `⁦${startRaw}–${endRaw}⁩`,
    html: `<bdi dir="ltr">${escapeHtml(`${startRaw}–${endRaw}`)}</bdi>`,
  };
}

function slotWhenLine(lessonName: string, startsAt: string, endsAt: string) {
  const date = dateFormat.format(new Date(startsAt));
  const { plain: range, html: rangeHtml } = formatTimeRangeIso(startsAt, endsAt);
  const lesson = lessonName ? `השיעור "${lessonName}"` : 'השיעור';
  const lessonHtml = lessonName ? `השיעור &quot;${escapeHtml(lessonName)}&quot;` : 'השיעור';
  return {
    plain: `${lesson} ב${date} בשעות ${range}`,
    html: `${lessonHtml} ב${escapeHtml(date)} בשעות ${rangeHtml}`,
  };
}

export function familyRecipientIds(
  members: { user_id: string; role: string; student_profile_id: string | null }[],
  studentProfileId: string,
): string[] {
  const ids = new Set<string>();
  for (const m of members) {
    if (m.role === 'parent') ids.add(m.user_id);
    else if (m.role === 'child' && m.student_profile_id === studentProfileId) ids.add(m.user_id);
  }
  return [...ids];
}

// Sends one notice to each recipient not already in `done` (ids delivered or
// skipped on an earlier run), and keeps going after a failure. The caller
// stores `done` with the released claim, so a retry reaches only the rest.
export async function deliverToEach<T extends { id: string }>(
  recipients: readonly T[],
  done: readonly string[],
  deliver: (person: T) => Promise<'sent' | 'skip' | 'fail'>,
): Promise<{ done: string[]; failed: boolean; anySent: boolean }> {
  const next = [...done];
  let failed = false;
  let anySent = false;
  for (const person of recipients) {
    if (next.includes(person.id)) continue;
    const outcome = await deliver(person);
    if (outcome === 'fail') {
      failed = true;
      continue;
    }
    if (outcome === 'sent') anySent = true;
    next.push(person.id);
  }
  return { done: next, failed, anySent };
}

function lessonWhenParts(lessonName: string, startsAt: string) {
  const date = dateFormat.format(new Date(startsAt));
  const timeRaw = timeFormat.format(new Date(startsAt));
  const time = `⁦${timeRaw}⁩`;
  const timeHtml = `<bdi dir="ltr">${escapeHtml(timeRaw)}</bdi>`;
  const lesson = lessonName ? `השיעור "${lessonName}"` : 'השיעור';
  const when = `${lesson} ב${date} בשעה ${time}`;
  const whenHtml = `${lessonName ? `השיעור &quot;${escapeHtml(lessonName)}&quot;` : 'השיעור'} ב${escapeHtml(date)} בשעה ${timeHtml}`;
  return { when, whenHtml };
}

export function buildFamilyBookingEmail({
  kind,
  tutorName,
  startsAt,
  endsAt,
  newStartsAt,
  newEndsAt,
  lessonName,
  studentName,
  myLessonsUrl,
  declineReason,
}: {
  kind: FamilyBookingKind;
  tutorName: string;
  startsAt: string;
  endsAt?: string;
  newStartsAt?: string;
  newEndsAt?: string;
  lessonName: string;
  studentName: string;
  myLessonsUrl: string;
  /** The tutor's note on a declined request (migration 0084). */
  declineReason?: string | null;
}): { subject: string; text: string; html: string } {
  const tutor = tutorName.trim();
  const student = studentName.trim();
  const tutorLabel = tutor || 'בעל המקצוע';
  const tutorLabelHtml = tutor ? escapeHtml(tutor) : 'בעל המקצוע';
  const { when, whenHtml } = lessonWhenParts(lessonName, startsAt);
  const forStudent = student ? ` עבור ${student}` : '';
  const forStudentHtml = student ? ` עבור ${escapeHtml(student)}` : '';
  const tutorPart = tutor ? ` עם ${tutor}` : '';
  const tutorPartHtml = tutor ? ` עם ${escapeHtml(tutor)}` : '';

  let summary: string;
  let summaryHtml: string;
  let extraPlain: string[] = [];
  let extraHtml: string[] = [];
  if (kind === 'confirmed') {
    summary = `השיעור${tutorPart}${forStudent} אושר.`;
    summaryHtml = `השיעור${tutorPartHtml}${forStudentHtml} אושר.`;
  } else if (kind === 'declined') {
    summary = `הבקשה לשיעור${tutorPart}${forStudent} לא אושרה.`;
    summaryHtml = `הבקשה לשיעור${tutorPartHtml}${forStudentHtml} לא אושרה.`;
    const reason = declineReason?.trim();
    if (reason) {
      extraPlain = [`סיבת הדחייה: ${reason}`];
      extraHtml = [pRtl(`סיבת הדחייה: ${escapeHtml(reason)}`)];
    }
  } else if (kind === 'auto_declined') {
    summary = `${tutorLabel} לא ענה בזמן לבקשה לשיעור${forStudent}. הבקשה נסגרה אוטומטית.`;
    summaryHtml = `${tutorLabelHtml} לא ענה בזמן לבקשה לשיעור${forStudentHtml}. הבקשה נסגרה אוטומטית.`;
  } else if (kind === 'tutor_rescheduled') {
    const oldSlot = slotWhenLine(lessonName, startsAt, endsAt ?? startsAt);
    const newSlot = slotWhenLine(
      lessonName,
      newStartsAt ?? startsAt,
      newEndsAt ?? newStartsAt ?? startsAt,
    );
    summary = `השיעור${forStudent} עם ${tutorLabel} הועבר למועד חדש.`;
    summaryHtml = `השיעור${forStudentHtml} עם ${tutorLabelHtml} הועבר למועד חדש.`;
    extraPlain = [`המועד הקודם: ${oldSlot.plain}`, `המועד החדש: ${newSlot.plain}`];
    extraHtml = [
      pRtl(`המועד הקודם: ${oldSlot.html}`),
      pRtl(`המועד החדש: ${newSlot.html}`),
    ];
  } else if (kind === 'tutor_account_deleted') {
    summary = `השיעור עם ${tutorLabel}${forStudent} בוטל, כי החשבון של בעל המקצוע נמחק מ־Comen.`;
    summaryHtml = `השיעור עם ${tutorLabelHtml}${forStudentHtml} בוטל, כי החשבון של בעל המקצוע נמחק מ־Comen.`;
  } else {
    summary = `השיעור${tutorPart}${forStudent} בוטל.`;
    summaryHtml = `השיעור${tutorPartHtml}${forStudentHtml} בוטל.`;
  }

  const RETRY_ANOTHER_TIME = 'אפשר לנסות לקבוע שיעור במועד אחר.';
  const RETRY_FIND_TUTOR = 'אפשר לחפש ב־Comen בעל מקצוע אחר ולקבוע שיעור חדש.';
  const RETRY_ANOTHER_TIME_OR_TUTOR =
    'אפשר לקבוע שיעור במועד אחר או לחפש בעל מקצוע אחר ב־Comen.';
  const retryLine =
    kind === 'declined' || kind === 'tutor_cancelled'
      ? RETRY_ANOTHER_TIME
      : kind === 'auto_declined'
        ? RETRY_ANOTHER_TIME_OR_TUTOR
      : kind === 'tutor_account_deleted'
        ? RETRY_FIND_TUTOR
        : '';

  const plainLines = ['שלום,', '', summary];
  if (kind === 'tutor_rescheduled') plainLines.push(...extraPlain);
  else plainLines.push(when, ...extraPlain);
  if (retryLine) plainLines.push('', retryLine);
  plainLines.push('', `לצפייה בשיעורים: ${myLessonsUrl}`, '', 'Comen');
  const plain = plainLines.join('\n');

  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const html = wrapRtlEmailHtml(
    [
      pRtl('שלום,'),
      pRtl(summaryHtml),
      ...(kind === 'tutor_rescheduled' ? extraHtml : [pRtl(whenHtml), ...extraHtml]),
      retryLine ? pRtl(retryLine) : '',
      pCenter(`<a href="${escapeHtml(myLessonsUrl)}" style="${btn}">לשיעורים שלי</a>`),
      pRtl('Comen'),
    ]
      .filter(Boolean)
      .join('\n'),
  );

  return { subject: FAMILY_SUBJECTS[kind], text: rlmPlainText(plain), html };
}

export const LESSON_REMINDER_ENQUEUE_MS = 24 * 3600 * 1000;

const israelDayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function israelDayKey(instant: Date | string): string {
  return israelDayKeyFormat.format(new Date(instant));
}

/** Mirrors enqueue_lesson_reminder_emails() row filter (demo flag is on tutors). */
export function shouldEnqueueLessonReminder(
  row: {
    status: string;
    tutor_id: string | null;
    starts_at: string;
    is_demo: boolean;
  },
  now: Date,
): boolean {
  if (row.status !== 'confirmed' || !row.tutor_id || row.is_demo) return false;
  const start = new Date(row.starts_at).getTime();
  const t = now.getTime();
  if (start <= t || start > t + LESSON_REMINDER_ENQUEUE_MS) return false;
  return true;
}

export function lessonReminderDayWord(startsAt: string, now: Date): 'היום' | 'מחר' {
  return israelDayKey(startsAt) === israelDayKey(now) ? 'היום' : 'מחר';
}

export function formatLessonLocationForEmail({
  online,
  in_person,
  regions,
  baseLocalityName,
}: {
  online: boolean;
  in_person: boolean;
  regions: string[];
  baseLocalityName?: string;
}): string {
  const place = baseLocalityName
    ? `${baseLocalityName} והסביבה`
    : regions.filter((r) => r !== 'אונליין').join(', ');
  const inPerson = place ? `פרונטלי (${place})` : 'פרונטלי';
  if (online && in_person) return `אונליין או ${inPerson}, בתיאום עם בעל המקצוע`;
  if (in_person) return inPerson;
  return online ? 'אונליין' : '';
}

export function buildLessonReminderEmail({
  tutorName,
  startsAt,
  endsAt,
  lessonName,
  studentName,
  locationLine,
  myLessonsUrl,
  now = new Date(),
}: {
  tutorName: string;
  startsAt: string;
  endsAt: string;
  lessonName: string;
  studentName?: string;
  locationLine?: string;
  myLessonsUrl: string;
  now?: Date;
}): { subject: string; text: string; html: string } {
  const tutor = tutorName.trim();
  const dayWord = lessonReminderDayWord(startsAt, now);
  const subject = tutor
    ? `תזכורת: שיעור ${dayWord} עם ${tutor}`
    : `תזכורת: שיעור ${dayWord}`;
  const date = dateFormat.format(new Date(startsAt));
  const { plain: range, html: rangeHtml } = formatTimeRangeIso(startsAt, endsAt);
  const lesson = lessonName ? `השיעור "${lessonName}"` : 'השיעור';
  const lessonHtml = lessonName ? `השיעור &quot;${escapeHtml(lessonName)}&quot;` : 'השיעור';
  const trimmed = studentName?.trim() ?? '';
  const student = trimmed === 'תלמיד/ה' || trimmed === 'ללא שם' ? '' : trimmed;
  const forStudent = student ? ` עבור ${student}` : '';
  const forStudentHtml = student ? ` עבור ${escapeHtml(student)}` : '';
  const tutorPart = tutor ? ` עם ${tutor}` : '';
  const tutorPartHtml = tutor ? ` עם ${escapeHtml(tutor)}` : '';
  const summary = `מחר יש לך שיעור${tutorPart}${forStudent}.`;
  const summaryToday = `היום יש לך שיעור${tutorPart}${forStudent}.`;
  const summaryLine = dayWord === 'היום' ? summaryToday : summary;
  const summaryHtml =
    dayWord === 'היום'
      ? `היום יש לך שיעור${tutorPartHtml}${forStudentHtml}.`
      : `מחר יש לך שיעור${tutorPartHtml}${forStudentHtml}.`;
  const whenPlain = `${lesson} ב${date} בשעות ${range}`;
  const whenHtml = `${lessonHtml} ב${escapeHtml(date)} בשעות ${rangeHtml}`;
  const location = locationLine?.trim() ?? '';
  const locationPlain = location ? `מיקום: ${location}` : '';
  const locationHtml = location ? pRtl(`מיקום: ${escapeHtml(location)}`) : '';

  const plainLines = ['שלום,', '', summaryLine, whenPlain];
  if (locationPlain) plainLines.push(locationPlain);
  plainLines.push('', `לצפייה בשיעורים: ${myLessonsUrl}`, '', 'Comen');
  const plain = plainLines.join('\n');

  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const html = wrapRtlEmailHtml(
    [
      pRtl('שלום,'),
      pRtl(summaryHtml),
      pRtl(whenHtml),
      locationHtml,
      pCenter(`<a href="${escapeHtml(myLessonsUrl)}" style="${btn}">לשיעורים שלי</a>`),
      pRtl('Comen'),
    ]
      .filter(Boolean)
      .join('\n'),
  );

  return { subject, text: rlmPlainText(plain), html };
}

export function buildTutorRejectedEmail({
  tutorName,
  reason,
}: {
  tutorName: string;
  reason?: string | null;
}): { subject: string; text: string; html: string } {
  const subject = 'הפרופיל שלך ב־Comen לא אושר';
  const name = tutorName.trim();
  const greeting = name ? `שלום ${name},` : 'שלום,';
  const greetingHtml = name ? `שלום ${escapeHtml(name)},` : 'שלום,';
  const intro = 'הפרופיל שלך ב־Comen לא אושר כרגע.';
  const trimmedReason = reason?.trim() ?? '';
  const reasonLine = trimmedReason ? `סיבה: ${trimmedReason}` : '';
  const reasonHtml = trimmedReason ? `סיבה: ${escapeHtml(trimmedReason)}` : '';
  const nextLine = 'אפשר לערוך את הפרופיל ולשלוח אותו שוב לבדיקה.';
  const appUrl = `${PUBLIC_APP_BASE}/`;
  const plainParts = [greeting, '', intro];
  if (reasonLine) plainParts.push(reasonLine);
  plainParts.push('', nextLine, '', `לכניסה ל־Comen: ${appUrl}`, '', 'Comen');
  const plain = plainParts.join('\n');
  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const html = wrapRtlEmailHtml(
    [
      pRtl(greetingHtml),
      pRtl(intro),
      reasonHtml ? pRtl(reasonHtml) : '',
      pRtl(nextLine),
      pCenter(`<a href="${escapeHtml(appUrl)}" style="${btn}">ל־Comen</a>`),
      pRtl('Comen'),
    ]
      .filter(Boolean)
      .join('\n'),
  );
  return { subject, text: rlmPlainText(plain), html };
}

// A claim error yields no rows and is recorded, so the caller can run the next queue.
export function applyClaimResult<T>(
  error: { message: string } | null,
  rows: T[] | null,
  failed: string[],
  queue: string,
): T[] {
  if (error) {
    failed.push(queue);
    return [];
  }
  return rows ?? [];
}

// Skip the approval mail unless the profile is still approved when the cron runs.
export function approvalEmailAction(status: string | null | undefined): 'send' | 'skip' {
  return status === 'approved' ? 'send' : 'skip';
}

// Subscriber mail waits until the profile is in search, and is dropped if it is no longer approved.
// Hidden test profiles (is_test) are dropped so a test approval cannot mail real subscribers.
export function alertDelivery(
  status: string | null | undefined,
  listable: boolean | null,
  isTest = false,
): 'send' | 'hold' | 'drop' {
  if (isTest) return 'drop';
  if (status !== 'approved') return 'drop';
  if (listable !== true) return 'hold';
  return 'send';
}

export function buildTutorApprovedEmail({
  tutorName,
  listed,
}: {
  tutorName: string;
  listed: boolean;
}): { subject: string; text: string; html: string } {
  const subject = 'הפרופיל שלך ב־Comen אושר';
  const name = tutorName.trim();
  const greeting = name ? `שלום ${name},` : 'שלום,';
  const greetingHtml = name ? `שלום ${escapeHtml(name)},` : 'שלום,';
  const bodyLine = listed
    ? 'הפרופיל שלך ב־Comen אושר ומופיע בחיפוש.'
    : 'הפרופיל שלך ב־Comen אושר. הוא יופיע בחיפוש אחרי שיוגדרו שעות פעילות וסוג מפגש.';
  const appUrl = `${PUBLIC_APP_BASE}/`;
  const plain = [greeting, '', bodyLine, '', `לכניסה ל־Comen: ${appUrl}`, '', 'Comen'].join('\n');
  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const html = wrapRtlEmailHtml(
    [
      pRtl(greetingHtml),
      pRtl(bodyLine),
      pCenter(`<a href="${escapeHtml(appUrl)}" style="${btn}">ל־Comen</a>`),
      pRtl('Comen'),
    ].join('\n'),
  );
  return { subject, text: rlmPlainText(plain), html };
}