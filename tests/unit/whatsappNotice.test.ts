/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';

import { deliverable, WEEKLY_SUMMARY_URL } from '../../supabase/functions/send-tutor-notices/notices.ts';
import {
  chooseNoticeChannel,
  confirmedPhone,
  inAppNoticeFields,
  isWhatsAppLimitError,
  validateTemplateCatalog,
  WHATSAPP_TEMPLATE_KEYS,
  whatsAppAddress,
  whatsappVariables,
  type WhatsAppTemplateDef,
  type WhatsAppTemplateKey,
} from '../../supabase/functions/send-tutor-notices/whatsapp.ts';
import {
  basicAuthHeader,
  deliverNotice,
  sendWhatsAppTemplate,
  twilioConfigFrom,
  type TwilioConfig,
} from '../../supabase/functions/send-tutor-notices/whatsappSend.ts';

const catalog = JSON.parse(readFileSync(new URL('../../supabase/whatsapp-templates.json', import.meta.url), 'utf8')) as {
  templates: WhatsAppTemplateDef[];
};

const twilio: TwilioConfig = {
  accountSid: 'ACtest',
  apiKeySid: 'SKtest',
  apiKeySecret: 'secret-test',
  messagingServiceSid: 'MGtest',
};

const phoneUser = {
  id: 'user-1',
  email: 'person@example.co.il',
  phone: '+972501234567',
  phone_confirmed_at: '2026-12-16T00:00:00.000Z',
};

const facts = {
  studentName: 'נועה',
  tutorName: 'דנה',
  startsAt: '2026-01-15T14:00:00.000Z',
  endsAt: '2026-01-15T15:00:00.000Z',
  newStartsAt: '2026-01-16T14:00:00.000Z',
  listed: true,
  reason: 'חסר ניסיון',
  subjects: ['מתמטיקה'],
  priceIls: 120,
  now: new Date('2026-01-14T12:00:00.000Z'),
  locationLine: 'אונליין',
};

function ready(overrides: Partial<Parameters<typeof chooseNoticeChannel>[0]> = {}) {
  return {
    flagOn: true,
    twilioReady: true,
    contentSid: 'HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    phone: '+972501234567',
    optedIn: true,
    email: 'person@example.co.il',
    ...overrides,
  };
}

describe('whatsapp channel', () => {
  it('uses WhatsApp only when the flag, secrets, template, phone and opt-in all exist', () => {
    assert.equal(chooseNoticeChannel(ready()), 'whatsapp');
    for (const overrides of [
      { flagOn: false },
      { twilioReady: false },
      { contentSid: null },
      { phone: null },
      { optedIn: false },
    ]) {
      assert.equal(chooseNoticeChannel(ready(overrides)), 'email');
    }
    assert.equal(chooseNoticeChannel(ready({ optedIn: false, email: null })), 'in_app');
    assert.equal(chooseNoticeChannel(ready({ email: 'nobody@example.com' })), 'whatsapp');
    assert.equal(chooseNoticeChannel(ready({ optedIn: false, email: '' })), 'in_app');
  });

  it('keeps a notice without a mailbox inside the length caps', () => {
    const fields = inAppNoticeFields('נושא\u200e', 'שורה\nשנייה');
    assert.equal(fields.title, 'נושא');
    assert.match(fields.body, /שורה/);
    assert.equal(inAppNoticeFields('', '').title, 'עדכון');
    assert.equal(inAppNoticeFields('א'.repeat(200), 'ב'.repeat(800)).title.length, 120);
    assert.equal(inAppNoticeFields('א'.repeat(200), 'ב'.repeat(800)).body.length, 500);
  });

  it('accepts a confirmed E.164 phone and ignores an unverified one', () => {
    assert.equal(confirmedPhone(phoneUser), '+972501234567');
    assert.equal(confirmedPhone({ ...phoneUser, phone_confirmed_at: null }), null);
    assert.equal(confirmedPhone({ ...phoneUser, phone: '0501234567' }), null);
    assert.equal(whatsAppAddress('+972501234567'), 'whatsapp:+972501234567');
  });

  it('treats 63018 and limit responses as a rate limit', () => {
    assert.equal(isWhatsAppLimitError(400, JSON.stringify({ code: 63018, message: 'Rate limit exceeded' })), true);
    assert.equal(isWhatsAppLimitError(429, ''), true);
    assert.equal(isWhatsAppLimitError(400, 'Template not found'), false);
  });

  it('keeps the catalog aligned with the migration', () => {
    assert.equal(validateTemplateCatalog(catalog.templates), null);
    for (const template of catalog.templates) assert.match(template.content_sid ?? '', /^HX[0-9a-f]{32}$/, template.key);
    // 0067 inserts every body; later migrations replace some by key, in file order.
    const dir = new URL('../../supabase/migrations/', import.meta.url);
    const files = readdirSync(dir).filter((name) => /^\d{4}_.*\.sql$/.test(name)).sort();
    const migration = files.find((name) => name.endsWith('_whatsapp_notices.sql'));
    assert.ok(migration);
    const bodies = new Map<string, string>();
    for (const file of files.slice(files.indexOf(migration))) {
      const text = readFileSync(new URL(file, dir), 'utf8');
      for (const match of text.matchAll(/\('([a-z0-9_]+)', \$wa\$(.*?)\$wa\$\)/g)) bodies.set(match[1], match[2]);
    }
    // A template in Meta review keeps the database on the approved body it replaces.
    assert.deepEqual(
      Object.fromEntries(bodies),
      Object.fromEntries(catalog.templates.map((template) => [template.key, template.live?.body ?? template.body])),
    );
    for (const template of catalog.templates) {
      if (template.live) assert.equal(template.live.body.replaceAll('Leenk', 'Comen'), template.body, template.key);
    }
    const sqlFrom = files
      .slice(files.indexOf(migration))
      .map((name) => readFileSync(new URL(name, dir), 'utf8'))
      .join('\n');
    for (const key of WHATSAPP_TEMPLATE_KEYS) assert.match(sqlFrom, new RegExp(`'${key}'`));
  });

  it('refuses bodies Meta rejects: an edge variable or too little fixed text', () => {
    const base = catalog.templates.find((item) => item.key === 'tutor_booking_confirmed');
    assert.ok(base);
    const withBody = (body: string) =>
      validateTemplateCatalog(catalog.templates.map((t) => (t === base ? { ...t, body } : t)));
    assert.equal(withBody('נקבע שיעור {{1}} בתאריך {{2}} בשעה {{3}}.'), 'tutor_booking_confirmed edge variable');
    assert.equal(withBody('{{1}} נקבע שיעור בתאריך {{2}} בשעה {{3}} ביומן שלך.'), 'tutor_booking_confirmed edge variable');
    assert.equal(withBody('נקבע שיעור {{1}} בתאריך {{2}} בשעה {{3}} ביומן.'), 'tutor_booking_confirmed too many variables');
    const withLive = (live: WhatsAppTemplateDef['live']) =>
      validateTemplateCatalog(catalog.templates.map((t) => (t === base ? { ...t, live } : t)));
    const live = { name: 'leenk_old', body: base.body, content_sid: `HX${'a'.repeat(32)}` };
    assert.equal(withLive(live), null);
    assert.equal(withLive({ ...live, body: base.body.replace('{{3}}', 'שלוש') }), 'tutor_booking_confirmed live placeholders');
    assert.equal(withLive({ ...live, content_sid: 'pending' }), 'tutor_booking_confirmed live sid');
  });

  it('names the product Comen in the fourteen branded templates', () => {
    const branded = [
      'tutor_cancel_admin',
      'tutor_approved',
      'tutor_rejected',
      'family_tutor_account_deleted',
      'lesson_reminder',
      'new_tutor_alert',
      'tutor_weekly_digest',
      'admin_new_tutor',
      'admin_content_report',
      'tutor_booking_confirmed',
      'family_confirmed',
      'family_auto_declined',
      'family_tutor_rescheduled',
      'tutor_weekly_digest_v2',
    ];
    for (const template of catalog.templates) {
      assert.equal(template.body.includes('מפגש'), false, template.key);
      assert.doesNotMatch(template.body, /Leenk|Mifgash/i, template.key);
      assert.doesNotMatch(template.name, /^leenk_/, template.key);
    }
    for (const key of branded) {
      const template = catalog.templates.find((item) => item.key === key);
      assert.ok(template);
      assert.match(template.body, /Comen/);
      assert.equal(template.name, `comen_${key}`);
      assert.match(template.content_sid ?? '', /^HX[0-9a-f]{32}$/);
    }
    const reminder = catalog.templates.find((item) => item.key === 'lesson_reminder');
    assert.equal(reminder?.name, 'comen_lesson_reminder');
    assert.equal(reminder?.body.match(/\{\{\d+\}\}/g)?.length, 5);
  });

  it('fills every template without a slash form or an empty variable', () => {
    const anonymous = { ...facts, studentName: 'תלמיד/ה' };
    for (const key of WHATSAPP_TEMPLATE_KEYS) {
      const template = catalog.templates.find((item) => item.key === key);
      assert.ok(template);
      const variables = whatsappVariables(key, key === 'tutor_cancel_student' ? anonymous : facts);
      const indexes = template.body.match(/\{\{(\d+)\}\}/g)?.map((token) => token.slice(2, -2)) ?? [];
      assert.deepEqual(Object.keys(variables), indexes);
      for (const value of Object.values(variables)) {
        assert.ok(value.trim());
        assert.equal(value.includes('\n'), false);
        // The weekly digest link is the only value with a slash.
        assert.equal(value.replace(WEEKLY_SUMMARY_URL, '').includes('/'), false);
      }
    }
    for (const template of catalog.templates) assert.doesNotMatch(template.body, /מורה/, template.key);
    const moved = whatsappVariables('family_tutor_rescheduled', facts);
    assert.match(moved['3'], /16/);
    assert.equal(whatsappVariables('new_tutor_alert', { ...facts, priceIls: 0 })['2'], 'השיעור ללא תשלום.');
    assert.deepEqual(whatsappVariables('admin_new_tutor', facts), { '1': 'דנה, מתמטיקה' });
    assert.deepEqual(whatsappVariables('admin_new_tutor', { subjects: [] }), { '1': 'ללא שם' });
    assert.deepEqual(
      whatsappVariables('admin_content_report', { reportTarget: 'פרופיל', reportReason: 'ספאם' }),
      { '1': 'פרופיל', '2': 'ספאם' },
    );
    assert.deepEqual(whatsappVariables('admin_content_report', {}), { '1': 'תוכן', '2': 'אחר' });
  });
});

describe('whatsapp delivery', () => {
  function calls() {
    const seen: { url: string; init: RequestInit }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      seen.push({ url: String(input), init: init ?? {} });
      return new Response('', { status: 201 });
    };
    return { seen, fetchImpl };
  }

  it('posts a content template with the API key and never puts the secret in the URL', async () => {
    const { seen, fetchImpl } = calls();
    const result = await sendWhatsAppTemplate(
      twilio,
      { toPhone: '+972501234567', contentSid: 'HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', variables: { '1': 'עם נועה\n' } },
      fetchImpl,
    );
    assert.deepEqual(result, { ok: true });
    assert.equal(seen.length, 1);
    assert.match(seen[0].url, /Accounts\/ACtest\/Messages\.json$/);
    assert.equal(seen[0].url.includes('secret-test'), false);
    const headers = seen[0].init.headers as Record<string, string>;
    assert.equal(headers.Authorization, basicAuthHeader('SKtest', 'secret-test'));
    const params = new URLSearchParams(String(seen[0].init.body));
    assert.equal(params.get('To'), 'whatsapp:+972501234567');
    assert.equal(params.get('MessagingServiceSid'), 'MGtest');
    assert.equal(params.get('ContentSid'), 'HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
    assert.equal(JSON.parse(params.get('ContentVariables') ?? '{}')['1'], 'עם נועה');
  });

  it('falls back to email when WhatsApp is limited or the send fails', async () => {
    const emails: string[] = [];
    const warnings: string[] = [];
    const limited: typeof fetch = async () => new Response(JSON.stringify({ code: 63018, message: 'limit' }), { status: 400 });
    const limitedResult = await deliverNotice({
      flagOn: true,
      twilio,
      contentSid: 'HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      user: phoneUser,
      optedIn: true,
      templateKey: 'lesson_reminder',
      variables: { '1': 'מחר' },
      email: phoneUser.email,
      fetchImpl: limited,
      warn: (message) => warnings.push(message),
      sendEmail: async () => {
        emails.push('limited');
      },
    });
    assert.equal(limitedResult, 'sent');
    assert.deepEqual(emails, ['limited']);
    assert.match(warnings[0], /limit/);

    const broken: typeof fetch = async () => {
      throw new Error('network');
    };
    const brokenResult = await deliverNotice({
      flagOn: true,
      twilio,
      contentSid: 'HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      user: phoneUser,
      optedIn: true,
      templateKey: 'lesson_reminder' satisfies WhatsAppTemplateKey,
      variables: {},
      email: phoneUser.email,
      fetchImpl: broken,
      sendEmail: async () => {
        emails.push('broken');
      },
    });
    assert.equal(brokenResult, 'sent');
    assert.deepEqual(emails, ['limited', 'broken']);
  });

  it('keeps a no-email notice in the app when WhatsApp is limited or off', async () => {
    const stored: string[] = [];
    const limited: typeof fetch = async () => new Response('63018', { status: 429 });
    const skip = await deliverNotice({
      flagOn: true,
      twilio,
      contentSid: 'HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      user: { ...phoneUser, email: null },
      optedIn: true,
      templateKey: 'tutor_approved',
      variables: {},
      email: null,
      fetchImpl: limited,
      sendEmail: async () => {
        throw new Error('should not email');
      },
      sendInApp: async () => {
        stored.push('limit');
      },
    });
    assert.equal(skip, 'sent');

    let called = false;
    const off = await deliverNotice({
      flagOn: true,
      twilio,
      contentSid: 'HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      user: { ...phoneUser, email: null },
      optedIn: false,
      templateKey: 'tutor_approved',
      variables: {},
      email: null,
      fetchImpl: async () => {
        called = true;
        return new Response('', { status: 201 });
      },
      sendEmail: async () => {
        throw new Error('should not email');
      },
      sendInApp: async () => {
        stored.push('off');
      },
    });
    assert.equal(off, 'sent');
    assert.equal(called, false);
    assert.deepEqual(stored, ['limit', 'off']);
    assert.equal(deliverable('nobody@example.com'), false);

    const missing = await deliverNotice({
      flagOn: false,
      twilio: null,
      contentSid: null,
      user: { ...phoneUser, email: null },
      optedIn: false,
      templateKey: 'tutor_approved',
      variables: {},
      email: null,
      sendEmail: async () => {
        throw new Error('should not email');
      },
    });
    assert.equal(missing, 'skip');
  });

  it('does not call Twilio when the flag or the secrets are missing', async () => {
    let called = false;
    const fetchImpl: typeof fetch = async () => {
      called = true;
      return new Response('', { status: 201 });
    };
    let emailed = false;
    const result = await deliverNotice({
      flagOn: false,
      twilio,
      contentSid: 'HXaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      user: phoneUser,
      optedIn: true,
      templateKey: 'tutor_approved',
      variables: {},
      email: phoneUser.email,
      fetchImpl,
      sendEmail: async () => {
        emailed = true;
      },
    });
    assert.equal(result, 'sent');
    assert.equal(called, false);
    assert.equal(emailed, true);
    assert.equal(twilioConfigFrom({}), null);
    assert.equal(
      twilioConfigFrom({
        accountSid: 'AC',
        apiKeySid: 'SK',
        apiKeySecret: 'x',
        messagingServiceSid: 'MG',
      })?.accountSid,
      'AC',
    );
  });

  it('sends admin notices to every admin login and the operator address', () => {
    const src = readFileSync(new URL('../../supabase/functions/send-tutor-notices/index.ts', import.meta.url), 'utf8');
    const helper = src.slice(src.indexOf('async function deliverAdminNotice('), src.indexOf('const admins = await loadAdmins()'));
    assert.match(helper, /deliverToEach\(admins, done, \(person\) => deliverTo\(person, mail, templateKey, facts\)\)/);
    assert.match(helper, /to: contactTo/);
    // Admins first: a failed admin send releases the row before the operator mail.
    assert.ok(helper.indexOf('result.failed') < helper.indexOf('to: contactTo'));
    assert.match(src, /\.or\('role\.eq\.admin,is_admin\.is\.true'\)/);
    for (const [queue, key] of [['admin_tutor_notice_emails', 'admin_new_tutor'], ['content_report_emails', 'admin_content_report']]) {
      const start = src.indexOf(`from('${queue}')`);
      assert.ok(start > 0, queue);
      const slice = src.slice(start, start + 2600);
      assert.match(slice, new RegExp(`deliverAdminNotice\\(row\\.delivered_to \\?\\? \\[\\], admins \\?\\? \\[\\], mail, '${key}'`));
      assert.equal(slice.includes('transport.sendMail'), false, queue);
    }
    const sql = readFileSync(new URL('../../supabase/migrations/0072_phone_first_auth.sql', import.meta.url), 'utf8');
    assert.match(sql, /alter column whatsapp_opt_in set default false/);
    assert.match(sql, /create table public\.in_app_notices/);
    assert.doesNotMatch(sql, /drop policy/i);
    assert.doesNotMatch(sql, /delete from/i);
  });
});
