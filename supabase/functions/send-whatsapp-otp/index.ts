// Supabase Auth Send SMS hook → WhatsApp authentication template. Deploy with
// --no-verify-jwt; payload integrity via Standard Webhooks (SEND_SMS_HOOK_SECRET).
// Logs are fixed strings only — never phone numbers or OTPs.
import { handleSendSmsHook } from './whatsappOtp.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('method not allowed', { status: 405 });
  }
  const rawBody = await req.text();
  const headers = {
    id: req.headers.get('webhook-id') ?? undefined,
    timestamp: req.headers.get('webhook-timestamp') ?? undefined,
    signature: req.headers.get('webhook-signature') ?? undefined,
  };
  return handleSendSmsHook(
    rawBody,
    headers,
    {
      SEND_SMS_HOOK_SECRET: Deno.env.get('SEND_SMS_HOOK_SECRET') ?? undefined,
      WHATSAPP_TOKEN: Deno.env.get('WHATSAPP_TOKEN') ?? undefined,
      WHATSAPP_PHONE_NUMBER_ID: Deno.env.get('WHATSAPP_PHONE_NUMBER_ID') ?? undefined,
      WHATSAPP_TEMPLATE_NAME: Deno.env.get('WHATSAPP_TEMPLATE_NAME') ?? undefined,
      WHATSAPP_TEMPLATE_LANG: Deno.env.get('WHATSAPP_TEMPLATE_LANG') ?? undefined,
    },
    fetch,
  );
});