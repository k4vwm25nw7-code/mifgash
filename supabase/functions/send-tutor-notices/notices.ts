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

export type CancelReason = 'student_account_deleted' | 'student_cancelled';

export function buildCancelEmail({
  tutorName,
  startsAt,
  lessonName,
  cancelReason,
  studentName = '',
}: {
  tutorName: string;
  startsAt: string;
  lessonName: string;
  cancelReason: CancelReason;
  studentName?: string;
}): { subject: string; text: string } {
  const date = dateFormat.format(new Date(startsAt));
  // LTR isolate so bidi never reorders the digits inside Hebrew text.
  const time = `⁦${timeFormat.format(new Date(startsAt))}⁩`;
  const lesson = lessonName ? `השיעור "${lessonName}"` : 'השיעור';
  const when = `${lesson} ב${date} בשעה ${time}`;
  const name = studentName.trim();
  const reasonLine =
    cancelReason === 'student_account_deleted'
      ? `${when} בוטל, כי התלמיד/ה מחק/ה את החשבון במפגש.`
      : name
        ? `${when} בוטל. ${name} ביטל/ה את השיעור במפגש.`
        : `${when} בוטל. התלמיד/ה ביטל/ה את השיעור במפגש.`;
  return {
    subject: `שיעור בוטל: ${date} בשעה ${time}`,
    text: [
      tutorName ? `שלום ${tutorName},` : 'שלום,',
      '',
      reasonLine,
      'השעה פנויה שוב ביומן שלך.',
      '',
      'מפגש',
    ].join('\n'),
  };
}

// Throwaway test addresses and empty addresses never get mail.
export function deliverable(email: string | null | undefined): boolean {
  const address = (email ?? '').trim().toLowerCase();
  return address.includes('@') && !address.endsWith('@example.com');
}

export const PUBLIC_APP_BASE = 'https://k4vwm25nw7-code.github.io/mifgash';

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildNewTutorAlertEmail({
  tutorName,
  tutorId,
  subjects,
  priceIls,
  unsubscribeUrl,
}: {
  tutorName: string;
  tutorId: string;
  subjects: string[];
  priceIls: number;
  unsubscribeUrl: string;
}): { subject: string; text: string; html: string } {
  const name = tutorName.trim() || 'מורה חדש/ה';
  const subjectLine = subjects.length ? subjects.join(', ') : 'מקצועות שונים';
  const priceLine = `החל מ-₪${priceIls} לשיעור`;
  const profileUrl = `${PUBLIC_APP_BASE}/tutor?id=${encodeURIComponent(tutorId)}`;
  const subject = `מורה חדש/ה במפגש: ${name}`;
  const text = [
    'שלום,',
    '',
    `מורה חדש/ה שמתאים/ה לסינון ששמרת: ${name} (${subjectLine}).`,
    priceLine,
    '',
    `פרופיל המורה: ${profileUrl}`,
    '',
    `לביטול התראה זו: ${unsubscribeUrl}`,
    '',
    'מפגש',
  ].join('\n');
  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const html = `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head><meta charset="utf-8"></head>
<body style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#111;margin:16px;">
<p>שלום,</p>
<p>מורה חדש/ה שמתאים/ה לסינון ששמרת: <strong>${escapeHtml(name)}</strong> (${escapeHtml(subjectLine)}).</p>
<p>${escapeHtml(priceLine)}</p>
<p><a href="${escapeHtml(profileUrl)}" style="${btn}">לפרופיל המורה</a></p>
<p style="font-size:14px;color:#555;"><a href="${escapeHtml(unsubscribeUrl)}">ביטול התראה זו</a></p>
<p>מפגש</p>
</body>
</html>`;
  return { subject, text, html };
}