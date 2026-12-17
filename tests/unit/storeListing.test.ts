/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const doc = readFileSync(new URL('../../docs/store-listing.md', import.meta.url), 'utf8');

function fences(): string[] {
  return [...doc.matchAll(/```text\n([\s\S]*?)\n```/g)].map((match) => match[1]);
}

const blocks = fences();

describe('store listing paste blocks', () => {
  it('has the store name, subtitle, descriptions, keywords and review notes', () => {
    assert.equal(blocks.length, 6);
    assert.equal(blocks[0], 'Leenk – מורים פרטיים');
    assert.ok(blocks[0].length <= 30);
    assert.ok(blocks[1].length <= 30);
    assert.ok(blocks[2].length <= 80);
    assert.ok(blocks[3].length <= 4000);
    assert.ok(blocks[4].length <= 100);
    assert.equal(/,\s|\s,/.test(blocks[4]), false);
    assert.match(blocks[5], /docs\/store-review-login\.md/);
  });

  it('points reviewers at the login note and keeps codes out', () => {
    assert.match(doc, /docs\/store-review-login\.md/);
    assert.equal(doc.includes('9990040'), false);
    assert.equal(doc.includes('9990041'), false);
    assert.equal(/\b\d{6}\b/.test(doc), false);
  });

  it('keeps slash gender forms and vendor names out of the paste text', () => {
    const banned =
      /supabase|expo|twilio|paybox|whatsapp|firebase|cloudflare|sentry|google|וואטסאפ|ווטסאפ|(?<![\u0590-\u05FF])ביט(?![\u0590-\u05FF])/i;
    for (const block of blocks) {
      assert.equal(/[\u0590-\u05FF]\/[\u0590-\u05FF]/.test(block), false, block);
      assert.equal(banned.test(block), false, block);
    }
  });
});
