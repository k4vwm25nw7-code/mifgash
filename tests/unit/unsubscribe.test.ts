/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  APP_UNSUBSCRIBE_URL,
  isOneClickPost,
  resolvePostToken,
  tokenFromJson,
  tokenFromSearchParams,
  unsubscribeRedirectUrl,
} from '../../supabase/functions/unsubscribe-tutor-alert/unsubscribe.ts';

describe('unsubscribeRedirectUrl', () => {
  it('points at the app unsubscribe route, encoding the token', () => {
    assert.equal(APP_UNSUBSCRIBE_URL, 'https://k4vwm25nw7-code.github.io/mifgash/unsubscribe');
    assert.equal(unsubscribeRedirectUrl(), APP_UNSUBSCRIBE_URL);
    assert.equal(unsubscribeRedirectUrl(''), APP_UNSUBSCRIBE_URL);
    assert.equal(unsubscribeRedirectUrl('  '), APP_UNSUBSCRIBE_URL);
    assert.equal(unsubscribeRedirectUrl('ab/c+d'), `${APP_UNSUBSCRIBE_URL}?token=ab%2Fc%2Bd`);
  });
});

describe('tokenFromSearchParams', () => {
  it('trims and rejects empty values', () => {
    assert.equal(tokenFromSearchParams(new URL('https://x.test').searchParams), null);
    assert.equal(tokenFromSearchParams(new URL('https://x.test?token=').searchParams), null);
    assert.equal(tokenFromSearchParams(new URL('https://x.test?token=+%20+').searchParams), null);
    assert.equal(tokenFromSearchParams(new URL('https://x.test?token=abc').searchParams), 'abc');
    assert.equal(tokenFromSearchParams(new URL('https://x.test?token=%20tok%20').searchParams), 'tok');
  });
});

describe('tokenFromJson', () => {
  it('reads { token } only from objects', () => {
    assert.equal(tokenFromJson(''), null);
    assert.equal(tokenFromJson('[]'), null);
    assert.equal(tokenFromJson('{"token":123}'), null);
    assert.equal(tokenFromJson('{"token":" t " }'), 't');
    assert.equal(tokenFromJson('{"token":""}'), null);
  });
});

describe('isOneClickPost', () => {
  it('matches RFC List-Unsubscribe POST bodies', () => {
    assert.equal(isOneClickPost('application/x-www-form-urlencoded', 'List-Unsubscribe=One-Click'), true);
    assert.equal(isOneClickPost('application/json', 'List-Unsubscribe=One-Click'), false);
    assert.equal(isOneClickPost('application/x-www-form-urlencoded', 'List-Unsubscribe=other'), false);
  });
});

describe('resolvePostToken', () => {
  const url = (search: string) => new URL(`https://fn.test/unsubscribe-tutor-alert${search}`);

  it('prefers the query string, then JSON', () => {
    assert.equal(resolvePostToken(url('?token=q'), 'application/json', '{"token":"b"}'), 'q');
    assert.equal(resolvePostToken(url(''), 'application/json', '{"token":"body"}'), 'body');
    assert.equal(resolvePostToken(url(''), 'text/plain', ''), null);
  });

  it('accepts one-click posts when the token is only in the query', () => {
    assert.equal(
      resolvePostToken(
        url('?token=click'),
        'application/x-www-form-urlencoded',
        'List-Unsubscribe=One-Click',
      ),
      'click',
    );
  });
});