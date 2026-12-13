// Pure rules for the tutor cancellation email. Import-free so `node --test`
// and the Deno Edge Function both load it. The email never names the student.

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

export function buildCancelEmail({
  tutorName,
  startsAt,
  lessonName,
}: {
  tutorName: string;
  startsAt: string;
  lessonName: string;
}): { subject: string; text: string } {
  const date = dateFormat.format(new Date(startsAt));
  // LTR isolate so bidi never reorders the digits inside Hebrew text.
  const time = `⁦${timeFormat.format(new Date(startsAt))}⁩`;
  const lesson = lessonName ? `השיעור "${lessonName}"` : 'השיעור';
  return {
    subject: `שיעור בוטל: ${date} בשעה ${time}`,
    text: [
      tutorName ? `שלום ${tutorName},` : 'שלום,',
      '',
      `${lesson} ב${date} בשעה ${time} בוטל, כי התלמיד/ה מחק/ה את החשבון במפגש.`,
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
