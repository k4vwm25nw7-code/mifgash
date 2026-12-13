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