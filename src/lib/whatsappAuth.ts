// Feature flag for WhatsApp OTP sign-in (see PLAN.md).
export function whatsappAuthEnabled(): boolean {
  return process.env.EXPO_PUBLIC_WHATSAPP_AUTH === 'true';
}