// Pure builder for the admin new-tutor notice. Loaded by node --test and Deno.

import {
  deliverable,
  escapeHtml,
  genderNoticeLine,
  newTutorPriceCopy,
  PUBLIC_APP_BASE,
  pRtl,
  rlmPlainText,
  wrapRtlEmailHtml,
} from './notices.ts';

function collapseWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

// A test profile must not reach a real admin by email, WhatsApp or an in-app
// notice. The insert trigger skips is_test, and the sender checks again because
// a lane login is flagged only after the outbox row exists.
export function adminNoticeAction(isTest: boolean | null | undefined): 'send' | 'skip' {
  return isTest === true ? 'skip' : 'send';
}

export function buildAdminNewTutorEmail({
  tutorName,
  subjects,
  priceIls,
  gender,
}: {
  tutorName: string;
  subjects: string[];
  priceIls: number;
  gender?: string | null;
}): { subject: string; text: string; html: string } {
  const name = collapseWhitespace(tutorName);
  const subjectLine = subjects.length ? subjects.join(', ') : 'מקצועות שונים';
  const price = newTutorPriceCopy(priceIls);
  const genderLine = genderNoticeLine(gender);
  const adminUrl = `${PUBLIC_APP_BASE}/admin`;
  const subject = name ? `פרופיל בעל מקצוע חדש ב־Comen: ${name}` : 'פרופיל בעל מקצוע חדש ב־Comen';
  const intro = name
    ? `פרופיל בעל מקצוע חדש ממתין לאישור: ${name} (${subjectLine}).`
    : `פרופיל בעל מקצוע חדש ממתין לאישור (${subjectLine}).`;
  const plain = [
    'שלום,',
    '',
    intro,
    price.plain,
    ...(genderLine ? [genderLine] : []),
    '',
    `אישור בעמוד הניהול: ${adminUrl}`,
    '',
    'Comen',
  ].join('\n');
  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const introHtml = name
    ? `פרופיל בעל מקצוע חדש ממתין לאישור: <strong>${escapeHtml(name)}</strong> (${escapeHtml(subjectLine)}).`
    : `פרופיל בעל מקצוע חדש ממתין לאישור (${escapeHtml(subjectLine)}).`;
  const inner = [
    pRtl('שלום,'),
    pRtl(introHtml),
    pRtl(price.html),
    ...(genderLine ? [pRtl(escapeHtml(genderLine))] : []),
    pRtl(`<a href="${escapeHtml(adminUrl)}" style="${btn}">אישור בעמוד הניהול</a>`, 'center'),
    pRtl('Comen'),
  ].join('\n');
  return { subject, text: rlmPlainText(plain), html: wrapRtlEmailHtml(inner) };
}
// Admin logins (role admin or the is_admin flag) that get admin notices
// themselves. A login whose email is the CONTACT_TO address already gets the
// operator mail, so it is left out.
export function adminNoticeRecipients<T extends { id: string; email?: string | null }>(
  admins: readonly T[],
  contactTo: string,
): T[] {
  const operator = deliverable(contactTo) ? contactTo.trim().toLowerCase() : '';
  const seen = new Set<string>();
  return admins.filter((admin) => {
    if (seen.has(admin.id)) return false;
    seen.add(admin.id);
    return !operator || (admin.email ?? '').trim().toLowerCase() !== operator;
  });
}
