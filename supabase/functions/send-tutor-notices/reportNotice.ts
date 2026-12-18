// Pure builder for the admin content-report mail. Loaded by node --test and Deno.

import { escapeHtml, PUBLIC_APP_BASE, pRtl, rlmPlainText, wrapRtlEmailHtml } from './notices.ts';

export const REPORT_TARGET_LABELS: Record<string, string> = {
  tutor: 'פרופיל',
  review: 'ביקורת',
  booking: 'הודעה',
};

export const REPORT_REASON_LABELS: Record<string, string> = {
  inappropriate: 'תוכן לא הולם',
  spam: 'ספאם',
  harassment: 'הטרדה',
  misleading: 'פרטים מטעים',
  other: 'אחר',
};

function oneLine(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export function buildContentReportEmail({
  targetType,
  reason,
  details,
  reportId,
}: {
  targetType: string;
  reason: string;
  details: string;
  reportId: string;
}): { subject: string; text: string; html: string } {
  const target = REPORT_TARGET_LABELS[targetType] ?? 'תוכן';
  const reasonLabel = REPORT_REASON_LABELS[reason] ?? 'אחר';
  const extra = oneLine(details);
  const adminUrl = `${PUBLIC_APP_BASE}/admin`;
  const subject = `דיווח חדש ב־Comen: ${target}`;
  const plain = [
    'שלום,',
    '',
    `התקבל דיווח על ${target}.`,
    `סיבה: ${reasonLabel}`,
    ...(extra ? [`פירוט: ${extra}`] : []),
    `מזהה: ${reportId}`,
    '',
    `טיפול בעמוד הניהול: ${adminUrl}`,
    '',
    'Comen',
  ].join('\n');
  const btn =
    'display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;' +
    'text-decoration:none;border-radius:6px;font-weight:bold;';
  const inner = [
    pRtl('שלום,'),
    pRtl(`התקבל דיווח על <strong>${escapeHtml(target)}</strong>.`),
    pRtl(`סיבה: ${escapeHtml(reasonLabel)}`),
    ...(extra ? [pRtl(`פירוט: ${escapeHtml(extra)}`)] : []),
    pRtl(`מזהה: ${escapeHtml(reportId)}`),
    pRtl(`<a href="${escapeHtml(adminUrl)}" style="${btn}">טיפול בעמוד הניהול</a>`, 'center'),
    pRtl('Comen'),
  ].join('\n');
  return { subject, text: rlmPlainText(plain), html: wrapRtlEmailHtml(inner) };
}
