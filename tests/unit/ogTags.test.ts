/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_TITLE,
  defaultOgTags,
  escapeHtml,
  loadTutorOgTags,
  OG_TUTOR_SELECT,
  ogReplacements,
  safeAvatarUrl,
  tutorOgTags,
  type OgFetch,
} from '../../src/lib/ogTags.ts';

const SB = 'https://splafkvueovbfavyllfd.supabase.co';
const ID = '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa';
const AVATAR = `${SB}/storage/v1/object/public/avatars/${ID}/avatar.jpg?v=abc123`;
const URL_ = 'https://mifgash-il.pages.dev/t?id=x';

const row = (over: Record<string, unknown> = {}) => ({
  display_name: 'דנה כהן',
  subjects: ['מתמטיקה', 'פיזיקה'],
  online: true,
  in_person: true,
  photo_url: null,
  status: 'approved',
  is_test: false,
  base_locality: { name_he: 'חיפה' },
  ...over,
});

describe('escapeHtml', () => {
  it('escapes markup and both quote kinds', () => {
    assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});

describe('safeAvatarUrl', () => {
  it('accepts only the project avatar object over https', () => {
    assert.equal(safeAvatarUrl(AVATAR, SB), AVATAR);
    assert.equal(safeAvatarUrl(AVATAR.replace('?v=abc123', ''), SB), AVATAR.replace('?v=abc123', ''));
    assert.equal(safeAvatarUrl('https://evil.example/avatar.jpg', SB), null);
    assert.equal(safeAvatarUrl(`${AVATAR}"><script>`, SB), null);
    assert.equal(safeAvatarUrl(AVATAR.replace('https', 'http'), SB.replace('https', 'http')), null);
    assert.equal(safeAvatarUrl(`${SB}/storage/v1/object/public/avatars/../x/avatar.jpg`, SB), null);
    assert.equal(safeAvatarUrl(null, SB), null);
  });
});

describe('tutorOgTags', () => {
  it('builds name, subjects, place and the call to action', () => {
    const tags = tutorOgTags(row(), URL_, SB);
    assert.equal(tags.title, 'דנה כהן · Comen');
    assert.equal(tags.description, 'מתמטיקה, פיזיקה · חיפה ואונליין · קביעת שיעור בקליק ב-Comen');
    assert.equal(tags.image, DEFAULT_OG_IMAGE);
    assert.equal(tags.defaultImage, true);
    assert.equal(tags.url, URL_);
  });

  it('names only online or only the locality', () => {
    assert.match(tutorOgTags(row({ in_person: false }), URL_, SB).description, /^מתמטיקה, פיזיקה · אונליין · /);
    assert.match(tutorOgTags(row({ online: false }), URL_, SB).description, /^מתמטיקה, פיזיקה · חיפה · /);
    assert.equal(
      tutorOgTags(row({ online: false, in_person: false, subjects: [] }), URL_, SB).description,
      'קביעת שיעור בקליק ב-Comen',
    );
  });

  it('uses a valid avatar and drops the default image size', () => {
    const tags = tutorOgTags(row({ photo_url: AVATAR }), URL_, SB);
    assert.equal(tags.image, AVATAR);
    assert.equal(tags.defaultImage, false);
    const r = ogReplacements(tags);
    assert.equal(r['meta[property="og:image:width"]'], null);
    assert.equal(r['meta[property="og:image:height"]'], null);
    assert.match(r['meta[name="twitter:card"]'] ?? '', /content="summary"/);
  });

  it('falls back to the defaults for missing, unapproved, test or nameless rows', () => {
    for (const r of [null, undefined, row({ status: 'pending' }), row({ is_test: true }), row({ is_test: undefined }), row({ display_name: '  ' })]) {
      assert.deepEqual(tutorOgTags(r, URL_, SB), defaultOgTags(URL_));
    }
  });

  it('cleans control characters and caps long names', () => {
    const tags = tutorOgTags(row({ display_name: `a\n\tb${'x'.repeat(200)}` }), URL_, SB);
    assert.ok(tags.title.startsWith('a b'));
    assert.ok(tags.title.length <= 80 + ' · Comen'.length);
  });
});

describe('ogReplacements', () => {
  it('escapes every value it writes', () => {
    const tags = tutorOgTags(row({ display_name: '"><script>alert(1)</script>' }), URL_, SB);
    const r = ogReplacements(tags);
    for (const html of Object.values(r)) {
      if (html === null) continue;
      assert.doesNotMatch(html, /<script/);
    }
    assert.equal(r.title, '<title>&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; · Comen</title>');
    assert.match(r['meta[property="og:title"]'] ?? '', /^<meta property="og:title" content="&quot;&gt;&lt;script/);
  });

  it('keeps the large card and image size for the default image', () => {
    const r = ogReplacements(defaultOgTags());
    assert.equal(r['meta[property="og:image"]'], `<meta property="og:image" content="${DEFAULT_OG_IMAGE}" />`);
    assert.equal(r['meta[property="og:image:width"]'], '<meta property="og:image:width" content="1200" />');
    assert.match(r['meta[name="twitter:card"]'] ?? '', /summary_large_image/);
    assert.equal(r.title, `<title>${DEFAULT_OG_TITLE}</title>`);
  });

  it('only targets tags the web shell has', () => {
    const shell = readFileSync(new URL('../../src/app/+html.tsx', import.meta.url), 'utf8');
    for (const selector of Object.keys(ogReplacements(defaultOgTags()))) {
      if (selector === 'title') continue;
      const [, attr, key] = /^meta\[(\w+)="([^"]+)"\]$/.exec(selector) ?? [];
      assert.ok(shell.includes(`<meta ${attr}="${key}"`), selector);
    }
  });
});

describe('loadTutorOgTags', () => {
  const ok = (body: unknown): OgFetch => async () => ({ ok: true, json: async () => body });

  it('queries only public columns of an approved non-test row', async () => {
    let seen = '';
    let headers: Record<string, string> = {};
    const tags = await loadTutorOgTags(ID, URL_, {
      supabaseUrl: SB,
      anonKey: 'anon',
      fetch: async (input, init) => {
        seen = input;
        headers = init.headers;
        return { ok: true, json: async () => [row()] };
      },
    });
    assert.equal(tags.title, 'דנה כהן · Comen');
    assert.ok(seen.startsWith(`${SB}/rest/v1/tutors?select=${encodeURIComponent(OG_TUTOR_SELECT)}`));
    assert.match(seen, new RegExp(`&id=eq\\.${ID}&status=eq\\.approved&is_test=eq\\.false&limit=1$`));
    assert.equal(headers.apikey, 'anon');
    assert.doesNotMatch(OG_TUTOR_SELECT, /phone|email|whatsapp/);
  });

  it('falls back on no id, empty result, http errors, bad json and network errors', async () => {
    const base = { supabaseUrl: SB, anonKey: 'anon' };
    const fallback = defaultOgTags(URL_);
    let called = false;
    assert.deepEqual(await loadTutorOgTags(null, URL_, { ...base, fetch: async () => { called = true; return { ok: true, json: async () => [] }; } }), fallback);
    assert.equal(called, false);
    assert.deepEqual(await loadTutorOgTags(ID, URL_, { ...base, fetch: ok([]) }), fallback);
    assert.deepEqual(await loadTutorOgTags(ID, URL_, { ...base, fetch: ok({ message: 'x' }) }), fallback);
    assert.deepEqual(await loadTutorOgTags(ID, URL_, { ...base, fetch: async () => ({ ok: false, json: async () => [row()] }) }), fallback);
    assert.deepEqual(
      await loadTutorOgTags(ID, URL_, { ...base, fetch: async () => ({ ok: true, json: async () => { throw new Error('bad'); } }) }),
      fallback,
    );
    assert.deepEqual(await loadTutorOgTags(ID, URL_, { ...base, fetch: async () => { throw new Error('offline'); } }), fallback);
  });
});
