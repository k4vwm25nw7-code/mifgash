import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { documentTitle, SITE_TITLE } from '../../src/lib/nav.ts';

describe('documentTitle', () => {
  it('puts the page title before the site name', () => {
    assert.equal(documentTitle('מועדפים'), 'מועדפים – Comen');
  });

  it('falls back to the site title without a page title', () => {
    assert.equal(documentTitle(), SITE_TITLE);
    assert.equal(documentTitle('  '), SITE_TITLE);
  });
});
