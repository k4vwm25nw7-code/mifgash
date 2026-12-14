/// <reference types="node" />
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  buildGraphMessageBody,
  graphMessagesUrl,
  graphRecipient,
  handleSendSmsHook,
  parseSendSmsPayload,
  sendWhatsAppOtp,
  verifyStandardWebhook,
  whatsappConfigFromEnv,
  type FetchLike,
} from '../../supabase/functions/send-whatsapp-otp/whatsappOtp.ts';

const HOOK_SECRET = `v1,whsec_${Buffer.from('whatsapp-otp-test-signing-key!!').toString('base64')}`;

function signBody(rawBody: string, id = 'msg_1', timestamp = String(Math.floor(Date.now() / 1000))): {
  id: string;
  timestamp: string;
  signature: string;
} {
  const key = Buffer.from(HOOK_SECRET.replace(/^v1,whsec_/, ''), 'base64');
  const sig = createHmac('sha256', key).update(`${id}.${timestamp}.${rawBody}`).digest('base64');
  return { id, timestamp, signature: `v1,${sig}` };
}

const samplePayload = JSON.stringify({
  user: { phone: '+972501234567' },
  sms: { otp: '123456' },
});

describe('parseSendSmsPayload', () => {
  it('extracts phone and otp from valid hook JSON', () => {
    assert.deepEqual(parseSendSmsPayload(samplePayload), { phone: '+972501234567', otp: '123456' });
  });

  it('accepts GoTrue phone without a leading plus', () => {
    const raw = JSON.stringify({
      user: { phone: '972501234567' },
      sms: { otp: '123456' },
    });
    assert.deepEqual(parseSendSmsPayload(raw), { phone: '+972501234567', otp: '123456' });
  });

  it('uses sms.phone for the delivery target (phone change)', () => {
    const raw = JSON.stringify({
      user: { phone: '972500000000', phone_change: '972509999999' },
      sms: { phone: '972501234567', otp: '123456' },
    });
    assert.deepEqual(parseSendSmsPayload(raw), { phone: '+972501234567', otp: '123456' });
  });

  it('falls back to user.phone_change when sms.phone is absent', () => {
    const raw = JSON.stringify({
      user: { phone: '', phone_change: '972501234567' },
      sms: { otp: '123456' },
    });
    assert.deepEqual(parseSendSmsPayload(raw), { phone: '+972501234567', otp: '123456' });
  });

  it('rejects when no deliverable phone in payload', () => {
    const raw = JSON.stringify({
      user: { phone: '' },
      sms: { otp: '123456' },
    });
    assert.equal(parseSendSmsPayload(raw), null);
  });

  it('rejects malformed or incomplete payloads', () => {
    assert.equal(parseSendSmsPayload(''), null);
    assert.equal(parseSendSmsPayload('{}'), null);
    assert.equal(parseSendSmsPayload(JSON.stringify({ user: {}, sms: { otp: '12' } })), null);
  });
});

describe('verifyStandardWebhook', () => {
  it('accepts a valid signature and rejects tampering', () => {
    const headers = signBody(samplePayload);
    assert.equal(verifyStandardWebhook(HOOK_SECRET, headers, samplePayload), true);
    assert.equal(verifyStandardWebhook(HOOK_SECRET, headers, samplePayload + ' '), false);
  });
});

describe('buildGraphMessageBody', () => {
  const config = {
    token: 't',
    phoneNumberId: 'pnid',
    templateName: 'auth_code',
    templateLang: 'he',
  };

  it('builds authentication template with body and copy-code button', () => {
    const body = buildGraphMessageBody('+972501234567', '654321', config);
    assert.equal(body.to, '972501234567');
    assert.equal(body.type, 'template');
    const template = body.template as Record<string, unknown>;
    assert.equal(template.name, 'auth_code');
    const components = template.components as Record<string, unknown>[];
    assert.equal(components.length, 2);
    assert.equal(components[0].type, 'body');
    assert.equal(components[1].type, 'button');
    assert.equal((components[1] as { sub_type: string }).sub_type, 'url');
  });
});

describe('graphRecipient and graphMessagesUrl', () => {
  it('strips plus and points at the phone-number messages edge', () => {
    assert.equal(graphRecipient('+972501234567'), '972501234567');
    assert.match(graphMessagesUrl('999'), /\/999\/messages$/);
  });
});

describe('whatsappConfigFromEnv', () => {
  it('returns null when any required secret is missing', () => {
    assert.equal(whatsappConfigFromEnv({}), null);
    assert.equal(
      whatsappConfigFromEnv({
        WHATSAPP_TOKEN: 'x',
        WHATSAPP_PHONE_NUMBER_ID: 'y',
      }),
      null,
    );
  });

  it('defaults template language to he', () => {
    const config = whatsappConfigFromEnv({
      WHATSAPP_TOKEN: 'tok',
      WHATSAPP_PHONE_NUMBER_ID: '123',
      WHATSAPP_TEMPLATE_NAME: 'verify',
    });
    assert.deepEqual(config, {
      token: 'tok',
      phoneNumberId: '123',
      templateName: 'verify',
      templateLang: 'he',
    });
  });
});

describe('sendWhatsAppOtp', () => {
  it('posts to Graph with bearer auth', async () => {
    let seenUrl = '';
    let seenInit: RequestInit | undefined;
    const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
      seenUrl = String(url);
      seenInit = init;
      return new Response('{}', { status: 200 });
    }) as FetchLike;
    const config = {
      token: 'graph-token',
      phoneNumberId: '42',
      templateName: 't',
      templateLang: 'he',
    };
    const result = await sendWhatsAppOtp(fetchFn, config, '+972501234567', '111222');
    assert.equal(result.ok, true);
    assert.match(seenUrl, /\/42\/messages/);
    assert.match(String(seenInit?.headers && (seenInit.headers as Record<string, string>).Authorization), /graph-token/);
  });
});

describe('handleSendSmsHook', () => {
  const waEnv = {
    SEND_SMS_HOOK_SECRET: HOOK_SECRET,
    WHATSAPP_TOKEN: 'tok',
    WHATSAPP_PHONE_NUMBER_ID: '1',
    WHATSAPP_TEMPLATE_NAME: 'auth',
  };

  it('does not call fetch when WhatsApp secrets are missing', async () => {
    let calls = 0;
    const fetchFn = (async () => {
      calls++;
      return new Response('{}', { status: 200 });
    }) as FetchLike;
    const headers = signBody(samplePayload);
    const res = await handleSendSmsHook(samplePayload, headers, { SEND_SMS_HOOK_SECRET: HOOK_SECRET }, fetchFn);
    assert.equal(res.status, 500);
    assert.equal(calls, 0);
    const json = await res.json();
    assert.equal(json.error.message, 'whatsapp not configured');
  });

  it('returns 401 when the signature is invalid', async () => {
    const fetchFn = fetch as FetchLike;
    const res = await handleSendSmsHook(samplePayload, { id: 'x', timestamp: '1', signature: 'v1,bad' }, waEnv, fetchFn);
    assert.equal(res.status, 401);
  });

  it('returns 200 and calls Graph when configured', async () => {
    let calls = 0;
    const fetchFn = (async () => {
      calls++;
      return new Response('{}', { status: 200 });
    }) as FetchLike;
    const headers = signBody(samplePayload);
    const res = await handleSendSmsHook(samplePayload, headers, waEnv, fetchFn);
    assert.equal(res.status, 200);
    assert.equal(calls, 1);
  });
});