// Pure builder for the admin new-tutor notice. Loaded by node --test and Deno.

import {
  escapeHtml,
  PUBLIC_APP_BASE,
  pRtl,
  rlmPlainText,
  wrapRtlEmailHtml,
} from './notices.ts';

function collapseWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export function buildAdminNewTutorEmail({
  tutorName,
  subjects,
  priceIls,
}: {
  tutorName: string;
  subjects: string[];
  priceIls: number;
}): { subject: string; text: string; html: string } {
  const name = collapseWhitespace(tutorName);
  const subjectLine = subjects.length ? subjects.join(', ') : 'מקצועות שונים';
  const priceLine = `החל מ-₪${priceIls} לשיעור`;
  const adminUrl = `${PUBLIC_APP_BASE}/admin`;
  const subject = name ? `פרופיל מורה חדש במפגש: ${name}` : 'פרופיל מורה חדש במפגש';
  const intro = name
    ? `פרופיל מורה חדש ממתין לאישור: ${name} (${subjectLine}).`
    : `פרופיל מורה חדש ממתין לאישור (${subjectLine}).`;
  const plain = [
    'שלום,',
    '',
    intro,
    priceLine,
    '',
    `אישור בעמוד הניהול: ${adminUrl}`,
    '',
    'מפגש',
  ].join('\n');
  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const priceHtml = `החל מ-<bdi dir="ltr">₪${priceIls}</bdi> לשיעור`;
  const introHtml = name
    ? `פרופיל מורה חדש ממתין לאישור: <strong>${escapeHtml(name)}</strong> (${escapeHtml(subjectLine)}).`
    : `פרופיל מורה חדש ממתין לאישור (${escapeHtml(subjectLine)}).`;
  const inner = [
    pRtl('שלום,'),
    pRtl(introHtml),
    pRtl(priceHtml),
    pRtl(`<a href="${escapeHtml(adminUrl)}" style="${btn}">אישור בעמוד הניהול</a>`, 'center'),
    pRtl('מפגש'),
  ].join('\n');
  return { subject, text: rlmPlainText(plain), html: wrapRtlEmailHtml(inner) };
}