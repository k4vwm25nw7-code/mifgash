import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  canTickCount,
  countTemplate,
  countTickSteps,
  COUNT_TICK_MAX,
  nextCountSnapshot,
  textWithCount,
} from '../../src/lib/countMotion.ts';
import {
  hrefPath,
  isModalRoute,
  modalStackAnimation,
  routeName,
  shouldCrossfadeNavigation,
  tabSwitchAnimation,
} from '../../src/lib/modalMotion.ts';

describe('count ticks', () => {
  it('steps toward the new total and always lands on it', () => {
    assert.deepEqual(countTickSteps(12, 12), []);
    assert.deepEqual(countTickSteps(1, 4), [2, 3, 4]);
    const far = countTickSteps(2, 80);
    assert.equal(far.length <= COUNT_TICK_MAX + 1, true);
    assert.equal(far[far.length - 1], 80);
    assert.equal(far[0] > 2, true);
  });

  it('ticks only inside one phrase, and crossfades the rest', () => {
    const many = (n: number) => ({ count: n, text: `נמצאו ${n} מורים` });
    assert.equal(countTemplate(many(12).text), countTemplate(many(3).text));
    assert.equal(canTickCount(many(12), many(3), false), true);
    assert.equal(canTickCount(many(12), many(3), true), false);
    assert.equal(canTickCount(many(12), { count: 1, text: 'נמצא מורה אחד' }, false), false);
    assert.equal(canTickCount(null, many(4), false), false);
    assert.equal(canTickCount(many(4), null, false), false);
    assert.equal(textWithCount('הצגת 12 בעלי מקצוע', 7), 'הצגת 7 בעלי מקצוע');
  });

  it('keeps the last search count while the next query loads', () => {
    const previous = { count: 13, text: 'נמצאו 13 מורים' };
    assert.deepEqual(nextCountSnapshot(previous, null, false), previous);
    const next = { count: 4, text: 'נמצאו 4 מורים' };
    assert.deepEqual(nextCountSnapshot(previous, next, false), next);
    assert.equal(nextCountSnapshot(previous, null, true), null);
  });
});

describe('modal and tab motion', () => {
  it('treats book, login and contact as the modal routes', () => {
    assert.equal(routeName('/book?type=1'), 'book');
    assert.equal(isModalRoute('/login'), true);
    assert.equal(isModalRoute('/contact/'), true);
    assert.equal(isModalRoute('/tutor?id=1'), false);
    assert.equal(hrefPath({ pathname: '/book', params: { type: 'a' } }), '/book');
    assert.equal(hrefPath('/login?next=/'), '/login?next=/');
  });

  it('crossfades only when entering or leaving a modal, and only if the browser can', () => {
    const base = { feature: true, reducedMotion: false };
    assert.equal(shouldCrossfadeNavigation({ ...base, from: '/tutor', to: '/book?type=1' }), true);
    assert.equal(shouldCrossfadeNavigation({ ...base, from: '/book', to: '/' }), true);
    assert.equal(shouldCrossfadeNavigation({ ...base, from: '/book', to: null }), true);
    assert.equal(shouldCrossfadeNavigation({ ...base, from: '/tutor', to: null }), false);
    assert.equal(shouldCrossfadeNavigation({ ...base, from: '/', to: '/tutor' }), false);
    assert.equal(shouldCrossfadeNavigation({ ...base, from: '/book', to: '/login' }), false);
    assert.equal(shouldCrossfadeNavigation({ ...base, from: '/book', to: 'mailto:a@b.c' }), false);
    assert.equal(shouldCrossfadeNavigation({ ...base, feature: false, from: '/tutor', to: '/book' }), false);
    assert.equal(
      shouldCrossfadeNavigation({ ...base, reducedMotion: true, from: '/tutor', to: '/contact' }),
      false,
    );
  });

  it('slides modals up, and fades tabs only after the first paint', () => {
    assert.equal(modalStackAnimation(false), 'slide_from_bottom');
    assert.equal(modalStackAnimation(true), 'none');
    assert.equal(tabSwitchAnimation(false, false), 'none');
    assert.equal(tabSwitchAnimation(true, false), 'fade');
    assert.equal(tabSwitchAnimation(true, true), 'none');
  });
});
