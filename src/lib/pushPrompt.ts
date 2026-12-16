// When the OS notification prompt may appear. Sign-in never asks; a booking
// or the profile row does, after the Hebrew explanation. Already-granted
// permission is only synced, with no dialog.

export type PushAskMoment = 'sign-in' | 'booking' | 'profile';

export const LESSON_REMINDER_OFFER = 'תזכורת תישלח למכשיר כיום לפני המפגש.';
export const LESSON_REMINDER_ACTION = 'הפעלת תזכורות';

export function shouldRequestPushPermission(moment: PushAskMoment, alreadyGranted: boolean): boolean {
  if (alreadyGranted) return false;
  return moment !== 'sign-in';
}
