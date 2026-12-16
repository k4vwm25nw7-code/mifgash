// Feature flag for phone OTP sign-in (SMS). The env name stays
// `EXPO_PUBLIC_WHATSAPP_AUTH`; it is off in every deployed environment.
export function whatsappAuthEnabled(): boolean {
  return process.env.EXPO_PUBLIC_WHATSAPP_AUTH === 'true';
}
