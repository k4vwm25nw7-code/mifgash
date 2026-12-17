/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { isExpoPushToken, pushPlatform, tokenAfterSave, tokenToRemove } from '../../src/lib/pushToken.ts';

const TOKEN = 'ExponentPushToken[abcDEF_123]';

describe('token save and remove', () => {
  it('remembers only an Expo push token, and only on iOS or Android', () => {
    assert.equal(isExpoPushToken(TOKEN), true);
    assert.equal(isExpoPushToken('ExpoPushToken[abc]'), true);
    assert.equal(tokenAfterSave(TOKEN), TOKEN);
    assert.equal(tokenAfterSave(''), null);
    assert.equal(tokenAfterSave('not-a-token'), null);
    assert.equal(tokenAfterSave('ExponentPushToken[has space]'), null);
    assert.equal(pushPlatform('ios'), 'ios');
    assert.equal(pushPlatform('android'), 'android');
    assert.equal(pushPlatform('web'), null);
  });

  it('removes the saved token once and then forgets it', () => {
    const first = tokenToRemove(TOKEN);
    assert.deepEqual(first, { remove: TOKEN, next: null });
    assert.deepEqual(tokenToRemove(first.next), { remove: null, next: null });
    assert.deepEqual(tokenToRemove('nope'), { remove: null, next: null });
  });

  it('gates the deployed sender on NOTIFY_PUSH_ENABLED', () => {
    const source = readFileSync(new URL('../../supabase/functions/send-lesson-reminders/index.ts', import.meta.url), 'utf8');
    assert.match(source, /pushSendingEnabled\(Deno\.env\.get\('NOTIFY_PUSH_ENABLED'\)\)/);
    assert.equal(source.includes('PUSH_SENDER_ENABLED'), true);
    assert.equal(source.includes("Deno.env.get('PUSH_SENDER_ENABLED')"), false);
  });
});