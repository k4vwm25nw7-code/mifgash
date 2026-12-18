/// <reference types="node" />
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { copyText, shareLink } from '../../src/lib/share.ts';

const original = globalThis.navigator;

afterEach(() => {
  Object.defineProperty(globalThis, 'navigator', { value: original, configurable: true });
});

describe('shareLink', () => {
  it('opens the share sheet with the title, the Hebrew line and the link', async () => {
    let payload: { title?: string; text?: string; url?: string } | undefined;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        share: async (data: { title?: string; text?: string; url?: string }) => {
          payload = data;
        },
      },
    });
    assert.equal(await shareLink('הדף שלי ב־Comen', 'https://x.test/t?id=a', 'שלום! אפשר לראות את הדף שלי ולקבוע מפגש'), 'shared');
    assert.deepEqual(payload, {
      title: 'הדף שלי ב־Comen',
      text: 'שלום! אפשר לראות את הדף שלי ולקבוע מפגש',
      url: 'https://x.test/t?id=a',
    });
  });

  it('copies the line and the link when the browser has no share sheet', async () => {
    let copied = '';
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText: async (text: string) => { copied = text; } } },
    });
    assert.equal(await shareLink('הדף שלי ב־Comen', 'https://x.test/t?id=a', 'שלום'), 'copied');
    assert.equal(copied, 'שלום\nhttps://x.test/t?id=a');
  });

  it('copies only the link when no line is given, matching older callers', async () => {
    let copied = '';
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText: async (text: string) => { copied = text; } } },
    });
    assert.equal(await shareLink('הפרופיל שלי ב־Comen', 'https://x.test/t?id=a'), 'copied');
    assert.equal(copied, 'https://x.test/t?id=a');
  });

  it('returns null when the sheet is closed', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        share: async () => {
          const error = new Error('closed');
          error.name = 'AbortError';
          throw error;
        },
      },
    });
    assert.equal(await shareLink('הדף שלי ב־Comen', 'https://x.test/t?id=a', 'שלום'), null);
  });

  it('falls back to the clipboard when the sheet fails', async () => {
    let copied = '';
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        share: async () => {
          throw new Error('unsupported');
        },
        clipboard: { writeText: async (text: string) => { copied = text; } },
      },
    });
    assert.equal(await shareLink('הדף שלי ב־Comen', 'https://x.test/t?id=a', 'שלום'), 'copied');
    assert.equal(copied, 'שלום\nhttps://x.test/t?id=a');
  });

  it('omits the line from the sheet when the caller passes none', async () => {
    let payload: { title?: string; text?: string; url?: string } | undefined;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        share: async (data: { title?: string; text?: string; url?: string }) => {
          payload = data;
        },
      },
    });
    assert.equal(await shareLink('הפרופיל שלי ב־Comen', 'https://x.test/t?id=a'), 'shared');
    assert.deepEqual(payload, { title: 'הפרופיל שלי ב־Comen', url: 'https://x.test/t?id=a' });
  });

  it('treats a blank line like no line and copies only the link', async () => {
    let copied = '';
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText: async (text: string) => { copied = text; } } },
    });
    assert.equal(await shareLink('הדף שלי ב־Comen', 'https://x.test/t?id=a', ''), 'copied');
    assert.equal(copied, 'https://x.test/t?id=a');
  });

  it('returns failed when the sheet and the clipboard both refuse', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        share: async () => {
          throw new Error('unsupported');
        },
        clipboard: { writeText: async () => { throw new Error('denied'); } },
      },
    });
    assert.equal(await shareLink('הדף שלי ב־Comen', 'https://x.test/t?id=a', 'שלום'), 'failed');
  });

  it('copies after a non-Error sheet rejection, and reports failed when that copy throws', async () => {
    let copied = '';
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: {
        share: async () => {
          throw 'unsupported';
        },
        clipboard: { writeText: async (text: string) => { copied = text; } },
      },
    });
    assert.equal(await shareLink('הדף שלי ב־Comen', 'https://x.test/t?id=a', 'שלום'), 'copied');
    assert.equal(copied, 'שלום\nhttps://x.test/t?id=a');

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { clipboard: { writeText: async () => { throw new Error('denied'); } } },
    });
    assert.equal(await copyText('https://x.test/t?id=a'), false);
    assert.equal(await shareLink('הדף שלי ב־Comen', 'https://x.test/t?id=a'), 'failed');
  });
});
