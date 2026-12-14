// Send SMS hook handler: verify Standard Webhooks, deliver OTP via WhatsApp Graph API.
// Import-free of app code; unit-tested with node --test and injected fetch.
import { Buffer } from 'node:buffer';
import { createHmac, timingSafeEqual } from 'node:crypto';

export const WEBHOOK_TOLERANCE_SECONDS = 5 * 60;
const GRAPH_API_VERSION = 'v21.0';
const SEND_TIMEOUT_MS = 10_000;

export type WebhookHeaders = {
  id?: string;
  timestamp?: string;
  signature?: string;
};

export type WhatsAppConfig = {
  token: string;
  phoneNumberId: string;
  templateName: string;
  templateLang: string;
};

export type SendSmsHookEnv = {
  SEND_SMS_HOOK_SECRET?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_TEMPLATE_NAME?: string;
  WHATSAPP_TEMPLATE_LANG?: string;
};

export function hookSigningKey(secret: string): Buffer | null {
  const trimmed = secret.trim();
  if (!trimmed) return null;
  const base64 = trimmed.replace(/^v1,whsec_/, '');
  try {
    const key = Buffer.from(base64, 'base64');
    return key.length > 0 ? key : null;
  } catch {
    return null;
  }
}

export function verifyStandardWebhook(
  hookSecret: string,
  headers: WebhookHeaders,
  rawBody: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > WEBHOOK_TOLERANCE_SECONDS) return false;
  const key = hookSigningKey(hookSecret);
  if (!key) return false;
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest();
  return signature.split(' ').some((entry) => {
    const [version, value] = entry.split(',');
    if (version !== 'v1' || !value) return false;
    try {
      const given = Buffer.from(value, 'base64');
      return given.length === expected.length && timingSafeEqual(given, expected);
    } catch {
      return false;
    }
  });
}

export type SendSmsPayload = { phone: string; otp: string };

/** GoTrue may send E.164 with or without a leading '+'; Graph expects digits only (see graphRecipient). */
function normalizeHookPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.startsWith('+') ? raw.slice(1) : raw;
  if (!/^[1-9]\d{6,14}$/.test(digits)) return null;
  return `+${digits}`;
}

export function parseSendSmsPayload(rawBody: string): SendSmsPayload | null {
  let data: unknown;
  try {
    data = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const user = record.user;
  const sms = record.sms;
  if (typeof user !== 'object' || user === null || Array.isArray(user)) return null;
  if (typeof sms !== 'object' || sms === null || Array.isArray(sms)) return null;
  const userRecord = user as Record<string, unknown>;
  const smsRecord = sms as Record<string, unknown>;
  const smsPhone = smsRecord.phone;
  const phoneRaw =
    typeof smsPhone === 'string' && smsPhone !== ''
      ? smsPhone
      : userRecord.phone_change || userRecord.phone;
  const phone = normalizeHookPhone(phoneRaw);
  const otp = smsRecord.otp;
  if (!phone) return null;
  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) return null;
  return { phone, otp };
}

export function whatsappConfigFromEnv(env: SendSmsHookEnv): WhatsAppConfig | null {
  const token = env.WHATSAPP_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const templateName = env.WHATSAPP_TEMPLATE_NAME?.trim();
  if (!token || !phoneNumberId || !templateName) return null;
  const templateLang = env.WHATSAPP_TEMPLATE_LANG?.trim() || 'he';
  return { token, phoneNumberId, templateName, templateLang };
}

export function graphRecipient(e164: string): string {
  return e164.startsWith('+') ? e164.slice(1) : e164;
}

export function buildGraphMessageBody(phone: string, otp: string, config: WhatsAppConfig): Record<string, unknown> {
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: graphRecipient(phone),
    type: 'template',
    template: {
      name: config.templateName,
      language: { code: config.templateLang },
      components: [
        { type: 'body', parameters: [{ type: 'text', text: otp }] },
        {
          type: 'button',
          sub_type: 'url',
          index: '0',
          parameters: [{ type: 'text', text: otp }],
        },
      ],
    },
  };
}

export function graphMessagesUrl(phoneNumberId: string): string {
  return `https://graph.facebook.com/${GRAPH_API_VERSION}/${phoneNumberId}/messages`;
}

export type FetchLike = typeof fetch;

export async function sendWhatsAppOtp(
  fetchFn: FetchLike,
  config: WhatsAppConfig,
  phone: string,
  otp: string,
): Promise<{ ok: true } | { ok: false; httpStatus: number }> {
  const url = graphMessagesUrl(config.phoneNumberId);
  const body = JSON.stringify(buildGraphMessageBody(phone, otp, config));
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.token}`,
      },
      body,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, httpStatus: 0 };
  }
  if (!response.ok) return { ok: false, httpStatus: response.status };
  return { ok: true };
}

function hookError(http_code: number, message: string): Response {
  return Response.json({ error: { http_code, message } }, { status: http_code });
}

export async function handleSendSmsHook(
  rawBody: string,
  headers: WebhookHeaders,
  env: SendSmsHookEnv,
  fetchFn: FetchLike,
): Promise<Response> {
  const hookSecret = env.SEND_SMS_HOOK_SECRET?.trim();
  if (!hookSecret) {
    console.error('send-whatsapp-otp: hook secret missing');
    return hookError(500, 'hook secret not configured');
  }
  if (!verifyStandardWebhook(hookSecret, headers, rawBody)) {
    return hookError(401, 'invalid signature');
  }
  const payload = parseSendSmsPayload(rawBody);
  if (!payload) return hookError(400, 'invalid payload');

  const waConfig = whatsappConfigFromEnv(env);
  if (!waConfig) {
    console.error('send-whatsapp-otp: whatsapp not configured');
    return hookError(500, 'whatsapp not configured');
  }

  const sent = await sendWhatsAppOtp(fetchFn, waConfig, payload.phone, payload.otp);
  if (!sent.ok) {
    console.error('send-whatsapp-otp: graph send failed');
    return hookError(502, 'whatsapp delivery failed');
  }
  return Response.json({});
}