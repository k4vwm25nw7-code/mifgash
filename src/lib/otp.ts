import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { getSupabase } from './supabase';

// The only module that sends and checks sign-in codes. SMS later: add 'sms'
// and its { phone } / type: 'sms' branch.
export type Channel = 'email';

export async function sendCode(channel: Channel, to: string): Promise<void> {
  const base = process.env.EXPO_BASE_URL ?? '';
  // The email also carries a magic link as a fallback; native apps get it
  // back through the mifgash:// scheme.
  const emailRedirectTo = Platform.OS === 'web' ? `${window.location.origin}${base}/` : Linking.createURL('/login');
  const { error } = await getSupabase().auth.signInWithOtp({ email: to, options: { emailRedirectTo } });
  if (error) throw new Error(error.message);
}

export async function verifyCode(channel: Channel, to: string, code: string): Promise<void> {
  const { error } = await getSupabase().auth.verifyOtp({ email: to, token: code, type: 'email' });
  if (error) throw new Error(error.message);
}
