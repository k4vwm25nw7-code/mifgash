/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  CONTACT_CATEGORIES,
  contactBody,
  contactBodyHtml,
  contactErrorText,
  contactSubmitNoticeText,
  contactSubject,
  MESSAGE_MAX,
  MESSAGE_MIN,
  messageLength,
  rateLimitIp,
  rateLimitKey,
  validateContact,
  type ContactErrorCode,
} from '../../src/lib/contact.ts';

const RLM = '\u200F';

function assertRlmLines(text: string) {
  for (const line of text.split('\n')) {
    assert.equal(line.charCodeAt(0), 0x200f, `line missing RLM: ${JSON.stringify(line)}`);
  }
}

function assertRtlTableInBody(html: string) {
  assert.ok(html.includes('dir="rtl"'), html);
  assert.ok(html.includes('text-align:right'), html);
  assert.ok(html.includes('<table role="presentation"'), html);
}

const ok = { category: 'שאלה', message: 'שלום, יש לי שאלה', replyEmail: '' };

describe('validateContact: message', () => {
  it('counts after trimming: 9 fails, 10 and 2000 pass, 2001 fails', () => {
    assert.deepEqual(validateContact({ ...ok, message: `  ${'א'.repeat(9)}  ` }), { ok: false, error: 'message_short' });
    const ten = validateContact({ ...ok, message: `  ${'א'.repeat(10)}\n` });
    assert.equal(ten.ok, true);
    assert.equal(ten.ok && ten.value.message, 'א'.repeat(10));
    assert.equal(validateContact({ ...ok, message: 'א'.repeat(MESSAGE_MAX) }).ok, true);
    assert.deepEqual(validateContact({ ...ok, message: 'א'.repeat(MESSAGE_MAX + 1) }), {
      ok: false,
      error: 'message_long',
    });
    assert.equal(MESSAGE_MIN, 10);
  });

  it('counts code points like char_length; a missing message is short', () => {
    assert.equal(messageLength(' 😀😀 '), 2);
    assert.deepEqual(validateContact({ category: 'שאלה' }), { ok: false, error: 'message_short' });
  });
});

describe('validateContact: category', () => {
  it('accepts only the 4 categories', () => {
    assert.deepEqual([...CONTACT_CATEGORIES], ['שאלה', 'בעיה טכנית', 'בעל מקצוע', 'אחר']);
    for (const category of CONTACT_CATEGORIES) assert.equal(validateContact({ ...ok, category }).ok, true, category);
    for (const category of ['', 'spam', undefined, 3, 'שאלה ']) {
      assert.deepEqual(validateContact({ ...ok, category }), { ok: false, error: 'category' }, String(category));
    }
  });
});

describe('validateContact: reply email', () => {
  it('accepts empty and a plain address (trimmed)', () => {
    assert.equal(validateContact({ ...ok, replyEmail: '' }).ok, true);
    assert.equal(validateContact({ ...ok, replyEmail: undefined }).ok, true);
    const r = validateContact({ ...ok, replyEmail: ' a@b.co ' });
    assert.equal(r.ok && r.value.replyEmail, 'a@b.co');
  });

  it('rejects header injection, a second @, spaces, non-strings and over 254 chars', () => {
    for (const replyEmail of [
      'a@b.co\r\nBcc: x@y.co',
      'a@b.co\nx',
      'a\u0000@b.co',
      'a@b@c.co',
      'a b@c.co',
      'nobody',
      'a@b',
      `${'a'.repeat(250)}@b.co`,
      42,
    ]) {
      assert.deepEqual(validateContact({ ...ok, replyEmail }), { ok: false, error: 'email' }, JSON.stringify(replyEmail));
    }
    assert.equal(`${'a'.repeat(249)}@b.co`.length, 254);
    assert.equal(validateContact({ ...ok, replyEmail: `${'a'.repeat(249)}@b.co` }).ok, true);
  });
});

describe('mail text', () => {
  it('subject names the category', () => {
    assert.equal(contactSubject('בעיה טכנית'), 'פנייה חדשה ב־Leenk: בעיה טכנית');
  });

  it('body is plain text with the category, reply address, sign-in flag and the message as is', () => {
    const body = contactBody({ category: 'בעל מקצוע', message: '<b>שלום</b> & תודה', replyEmail: 'a@b.co', signedIn: true });
    assert.equal(
      body,
      [
        `${RLM}קטגוריה: בעל מקצוע`,
        `${RLM}מייל לתשובה: a@b.co`,
        `${RLM}נשלח מחשבון מחובר: כן`,
        RLM,
        `${RLM}<b>שלום</b> & תודה`,
      ].join('\n'),
    );
    assertRlmLines(body);
    const anon = contactBody({ category: 'אחר', message: 'הודעה ארוכה מספיק', replyEmail: '', signedIn: false });
    assert.match(anon, /מייל לתשובה: לא נמסר/);
    assert.match(anon, /מחשבון מחובר: לא/);
    assertRlmLines(anon);
  });

  it('html body escapes markup and wraps RTL table', () => {
    const html = contactBodyHtml({
      category: 'בעל מקצוע',
      message: 'שורה א\nשורה ב',
      replyEmail: 'a@b.co',
      signedIn: true,
    });
    assertRtlTableInBody(html);
    assert.ok(html.includes('שורה א<br>שורה ב'), html);
    assert.ok(html.includes('<bdi dir="ltr">a@b.co</bdi>'), html);
  });
});

describe('contactSubmitNoticeText', () => {
  it('delivered thanks the user; queued says the message is saved for later delivery', () => {
    assert.equal(contactSubmitNoticeText('delivered'), 'הפנייה נשלחה, תודה!');
    assert.equal(contactSubmitNoticeText('queued'), 'הפנייה נשמרה ותישלח אלינו בהקדם.');
  });
});

describe('contactErrorText', () => {
  it('has Hebrew text for every code and falls back to the server text', () => {
    const codes: ContactErrorCode[] = [
      'message_short',
      'message_long',
      'category',
      'email',
      'too_fast',
      'rate_limited',
      'too_large',
      'bad_request',
      'forbidden',
      'network',
      'server',
    ];
    for (const code of codes) assert.match(contactErrorText(code), /[֐-׿]/, code);
    assert.equal(new Set(codes.map(contactErrorText)).size, codes.length);
    assert.equal(contactErrorText('method_not_allowed'), contactErrorText('server'));
    assert.equal(contactErrorText('toString'), contactErrorText('server'));
  });
});

describe('rateLimitIp', () => {
  const h = (init: Record<string, string>) => new Headers(init);

  it('uses the gateway-set cf-connecting-ip', () => {
    assert.equal(rateLimitIp(h({ 'cf-connecting-ip': ' 203.0.113.7 ' })), '203.0.113.7');
  });

  it('ignores caller-controlled x-forwarded-for and x-real-ip', () => {
    assert.equal(rateLimitIp(h({ 'x-forwarded-for': '198.51.100.1, 10.0.0.1' })), 'unknown');
    assert.equal(rateLimitIp(h({ 'x-real-ip': '198.51.100.2' })), 'unknown');
    assert.equal(
      rateLimitIp(h({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1', 'x-real-ip': '198.51.100.2' })),
      '203.0.113.7',
    );
  });

  it('puts requests without a trusted IP in one shared bucket', () => {
    assert.equal(rateLimitIp(h({})), 'unknown');
    assert.equal(rateLimitIp(h({ 'cf-connecting-ip': '   ' })), 'unknown');
  });
});

describe('rateLimitKey', () => {
  const h = (init: Record<string, string>) => new Headers(init);
  const user = '6f1c2d3e-4b5a-4978-8a1b-2c3d4e5f6a7b';

  it('keys on the trusted IP when there is one, signed in or not', () => {
    assert.equal(rateLimitKey(h({ 'cf-connecting-ip': '203.0.113.7' }), null), '203.0.113.7');
    assert.equal(rateLimitKey(h({ 'cf-connecting-ip': '203.0.113.7' }), user), '203.0.113.7');
  });

  it('gives a signed-in caller without a trusted IP its own bucket', () => {
    assert.equal(rateLimitKey(h({}), user), `user:${user}`);
    assert.equal(rateLimitKey(h({ 'x-forwarded-for': '198.51.100.1' }), user), `user:${user}`);
  });

  it('refuses a signed-out caller with no trusted IP instead of a shared bucket', () => {
    assert.equal(rateLimitKey(h({}), null), null);
    assert.equal(rateLimitKey(h({ 'x-forwarded-for': '198.51.100.1' }), null), null);
    assert.equal(rateLimitKey(h({ 'cf-connecting-ip': '   ' }), null), null);
  });
});

describe('function copy', () => {
  it('supabase/functions/contact/contact.ts is identical to src/lib/contact.ts', () => {
    const root = new URL('../../', import.meta.url);
    assert.equal(
      readFileSync(new URL('supabase/functions/contact/contact.ts', root), 'utf8'),
      readFileSync(new URL('src/lib/contact.ts', root), 'utf8'),
    );
  });
});
