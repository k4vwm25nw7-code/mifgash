// Twilio Programmable Messaging call for one approved Content template.
// Secrets stay in the caller. Tests pass a mock fetch and never dial a real number.

import { deliverable } from './notices.ts';
import {
  chooseNoticeChannel,
  confirmedPhone,
  isWhatsAppLimitError,
  sanitizeTemplateValue,
  whatsAppAddress,
} from './whatsapp.ts';

export type TwilioConfig = {
  accountSid: string;
  apiKeySid: string;
  apiKeySecret: string;
  messagingServiceSid: string;
};

export type NoticeRecipient = {
  id: string;
  email?: string | null;
  phone?: string | null;
  phone_confirmed_at?: string | null;
};

export type WhatsAppSendResult = { ok: true } | { ok: false; limit: boolean; status: number };

export function twilioConfigFrom(env: {
  accountSid?: string;
  apiKeySid?: string;
  apiKeySecret?: string;
  messagingServiceSid?: string;
}): TwilioConfig | null {
  const accountSid = env.accountSid?.trim() ?? '';
  const apiKeySid = env.apiKeySid?.trim() ?? '';
  const apiKeySecret = env.apiKeySecret?.trim() ?? '';
  const messagingServiceSid = env.messagingServiceSid?.trim() ?? '';
  if (!accountSid || !apiKeySid || !apiKeySecret || !messagingServiceSid) return null;
  return { accountSid, apiKeySid, apiKeySecret, messagingServiceSid };
}

export function basicAuthHeader(apiKeySid: string, apiKeySecret: string): string {
  return `Basic ${btoa(`${apiKeySid}:${apiKeySecret}`)}`;
}

export async function sendWhatsAppTemplate(
  config: TwilioConfig,
  args: { toPhone: string; contentSid: string; variables: Record<string, string> },
  fetchImpl: typeof fetch = fetch,
): Promise<WhatsAppSendResult> {
  const variables: Record<string, string> = {};
  for (const [key, value] of Object.entries(args.variables)) variables[key] = sanitizeTemplateValue(value);
  const body = new URLSearchParams({
    To: whatsAppAddress(args.toPhone),
    MessagingServiceSid: config.messagingServiceSid,
    ContentSid: args.contentSid,
    ContentVariables: JSON.stringify(variables),
  });
  const res = await fetchImpl(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: basicAuthHeader(config.apiKeySid, config.apiKeySecret),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    },
  );
  if (res.ok) return { ok: true };
  const text = await res.text();
  return { ok: false, limit: isWhatsAppLimitError(res.status, text), status: res.status };
}

// True only when Meta approved the Content template for WhatsApp. Any error,
// a pending review or a rejection is false, so the caller keeps the older
// template.
export async function whatsAppTemplateApproved(
  config: TwilioConfig,
  contentSid: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const res = await fetchImpl(`https://content.twilio.com/v1/Content/${encodeURIComponent(contentSid)}/ApprovalRequests`, {
      headers: { Authorization: basicAuthHeader(config.apiKeySid, config.apiKeySecret) },
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { whatsapp?: { status?: string } };
    return json.whatsapp?.status === 'approved';
  } catch {
    return false;
  }
}

export async function deliverNotice(args: {
  flagOn: boolean;
  twilio: TwilioConfig | null;
  contentSid: string | null;
  user: NoticeRecipient | null;
  optedIn: boolean;
  templateKey: string;
  variables: Record<string, string>;
  email: string | null | undefined;
  sendEmail: () => Promise<void>;
  sendInApp?: () => Promise<void>;
  fetchImpl?: typeof fetch;
  warn?: (message: string) => void;
}): Promise<'sent' | 'skip' | 'fail'> {
  const phone = confirmedPhone(args.user);
  const channel = chooseNoticeChannel({
    flagOn: args.flagOn,
    twilioReady: args.twilio !== null,
    contentSid: args.contentSid,
    phone,
    optedIn: args.optedIn,
    email: args.email,
  });
  if (channel === 'whatsapp' && args.twilio && phone && args.contentSid) {
    let result: WhatsAppSendResult;
    try {
      result = await sendWhatsAppTemplate(
        args.twilio,
        { toPhone: phone, contentSid: args.contentSid, variables: args.variables },
        args.fetchImpl,
      );
    } catch {
      result = { ok: false, limit: false, status: 0 };
      args.warn?.(`send-tutor-notices: WhatsApp failed for ${args.templateKey} (network), using fallback`);
    }
    if (result.ok) return 'sent';
    if (result.status !== 0) {
      args.warn?.(
        result.limit
          ? `send-tutor-notices: WhatsApp limit for ${args.templateKey}, using fallback`
          : `send-tutor-notices: WhatsApp failed for ${args.templateKey} (${result.status}), using fallback`,
      );
    }
  } else if (args.flagOn && args.twilio && phone && args.optedIn && !args.contentSid) {
    args.warn?.(`send-tutor-notices: no WhatsApp template for ${args.templateKey}, using fallback`);
  }
  if (deliverable(args.email)) {
    try {
      await args.sendEmail();
      return 'sent';
    } catch {
      return 'fail';
    }
  }
  if (!args.sendInApp) return 'skip';
  try {
    await args.sendInApp();
    return 'sent';
  } catch {
    return 'fail';
  }
}
