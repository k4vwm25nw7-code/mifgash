import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(import.meta.dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('approved profile status on the professional profile', () => {
  it('says the approved profile is shown to everyone, with no period', () => {
    const source = read('src/app/become-tutor.tsx');
    assert.match(source, /approved: 'הפרופיל אושר ומוצג לכולם',/);
    assert.equal(source.includes('הפרופיל אושר ומוצג בחיפוש'), false);
  });

  it('keeps the dashboard lines about a profile that is not in search', () => {
    const source = read('src/app/(tabs)/dashboard.tsx');
    assert.match(source, /הפרופיל מאושר, אבל עדיין לא מוצג בחיפוש\./);
    assert.match(source, /הפרופיל לא מוצג בחיפוש עד שיוגדרו סוגי שיעור ושעות פנויות\./);
  });
});
