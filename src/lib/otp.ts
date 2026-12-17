import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { PHONE_OTP_CHANNEL } from './authFlow';
import { getSupabase } from './supabase';

// The only module that sends and checks sign-in codes and contact verification.
// Errors are rethrown as Supabase returns them (`code`, `status`), so
// `otpErrorMessage` in `authFlow.ts` can name the cause.
export type Channel = 'email' | 'phone';

function emailRedirectTo(): string {
  const base = process.env.EXPO_BASE_URL ?? '';
  // Emails also carry a magic link; native apps get it back through the
  // mifgash:// scheme.
  return Platform.OS === 'web' ? `${window.location.origin}${base}/` : Linking.createURL('/login');
}

// Phone codes go out by SMS (Twilio Verify behind the Supabase phone provider).
export async function sendCode(channel: Channel, to: string): Promise<void> {
  const { error } =
    channel === 'phone'
      ? await getSupabase().auth.signInWithOtp({ phone: to, options: { channel: PHONE_OTP_CHANNEL } })
      : await getSupabase().auth.signInWithOtp({ email: to, options: { emailRedirectTo: emailRedirectTo() } });
  if (error) throw error;
}

export async function verifyCode(channel: Channel, to: string, code: string): Promise<void> {
  const { error } =
    channel === 'phone'
      ? await getSupabase().auth.verifyOtp({ phone: to, token: code, type: 'sms' })
      : await getSupabase().auth.verifyOtp({ email: to, token: code, type: 'email' });
  if (error) throw error;
}

// Adds a phone or an email to the signed-in login. Supabase refuses one that
// belongs to another login (`phone_exists` / `email_exists`); accounts are never merged.
export async function addContact(channel: Channel, to: string): Promise<void> {
  // PUT /user takes `channel`; the typed attributes do not list it yet.
  const attributes = channel === 'phone' ? { phone: to, channel: PHONE_OTP_CHANNEL } : { email: to };
  const { error } = await getSupabase().auth.updateUser(attributes, { emailRedirectTo: emailRedirectTo() });
  if (error) throw error;
}

export async function verifyAddContact(channel: Channel, to: string, code: string): Promise<void> {
  const { error } =
    channel === 'phone'
      ? await getSupabase().auth.verifyOtp({ phone: to, token: code, type: 'phone_change' })
      : await getSupabase().auth.verifyOtp({ email: to, token: code, type: 'email_change' });
  if (error) throw error;
}
