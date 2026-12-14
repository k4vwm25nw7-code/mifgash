import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

import { getSupabase } from './supabase';

// The only module that sends and checks sign-in codes and phone verification.
export type Channel = 'email' | 'phone';

export async function sendCode(channel: Channel, to: string): Promise<void> {
  if (channel === 'phone') {
    const { error } = await getSupabase().auth.signInWithOtp({ phone: to });
    if (error) throw new Error(error.message);
    return;
  }
  const base = process.env.EXPO_BASE_URL ?? '';
  // The email also carries a magic link as a fallback; native apps get it
  // back through the mifgash:// scheme.
  const emailRedirectTo = Platform.OS === 'web' ? `${window.location.origin}${base}/` : Linking.createURL('/login');
  const { error } = await getSupabase().auth.signInWithOtp({ email: to, options: { emailRedirectTo } });
  if (error) throw new Error(error.message);
}

export async function verifyCode(channel: Channel, to: string, code: string): Promise<void> {
  if (channel === 'phone') {
    const { error } = await getSupabase().auth.verifyOtp({ phone: to, token: code, type: 'sms' });
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await getSupabase().auth.verifyOtp({ email: to, token: code, type: 'email' });
  if (error) throw new Error(error.message);
}

export async function addPhone(phone: string): Promise<void> {
  const { error } = await getSupabase().auth.updateUser({ phone });
  if (error) throw new Error(error.message);
}

export async function verifyAddPhone(phone: string, code: string): Promise<void> {
  const { error } = await getSupabase().auth.verifyOtp({ phone, token: code, type: 'phone_change' });
  if (error) throw new Error(error.message);
}