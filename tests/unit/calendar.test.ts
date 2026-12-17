/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { calendarUtc, googleCalendarUrl, lessonEvent, type LessonEventInput } from '../../src/lib/calendar.ts';

const tutor = {
  display_name: 'דנה כהן',
  phone: '+972501234567',
  email: 'dana@example.com',
  whatsapp: '+972521234567',
  online: true,
  in_person: true,
  regions: ['מרכז', 'אונליין'],
};
const input: LessonEventInput = {
  starts_at: '2026-12-14T14:00:00.000Z',
  ends_at: '2026-12-14T15:00:00.000Z',
  note: 'פרק 3, משוואות',
  lessonType: 'שיעור מתמטיקה',
  viewer: 'student',
  tutor,
  link: 'https://example.com/mifgash/tutor?id=t1',
};

describe('calendarUtc', () => {
  it('formats an instant as basic UTC with Z', () => {
    assert.equal(calendarUtc(new Date('2026-12-14T14:05:09.123Z')), '20261214T140509Z');
  });
});

describe('lessonEvent', () => {
  it('gives the student the tutor name, contact, note and page link', () => {
    const e = lessonEvent(input);
    assert.equal(e.start.toISOString(), input.starts_at);
    assert.deepEqual(e.description.split('\n'), [
      'שיעור מתמטיקה עם דנה כהן',
      'טלפון: +972501234567',
      'מייל: dana@example.com',
      'וואטסאפ: https://wa.me/972521234567',
      'הערה: פרק 3, משוואות',
      input.link,
    ]);
  });
  it('gives the tutor no student identity and none of its own contact', () => {
    const e = lessonEvent({ ...input, viewer: 'tutor', link: 'https://example.com/mifgash/dashboard' });
    assert.equal(e.title, 'שיעור מתמטיקה');
    assert.equal(e.description.split('\n')[0], 'שיעור מתמטיקה');
    assert.equal(e.description.includes('+972'), false);
    assert.equal(e.description.includes('דנה'), false);
  });
  it('locations: online only, in person only, unknown tutor; no lesson type', () => {
    assert.equal(lessonEvent(input).location, 'אונליין או פרונטלי (מרכז), בתיאום עם בעל המקצוע');
    assert.equal(lessonEvent({ ...input, tutor: { ...tutor, in_person: false } }).location, 'אונליין');
    assert.equal(lessonEvent({ ...input, tutor: { ...tutor, online: false } }).location, 'פרונטלי (מרכז)');
    assert.equal(
      lessonEvent({ ...input, tutor: { ...tutor, online: false, base_locality: { name_he: 'רמת גן' } } }).location,
      'פרונטלי (רמת גן והסביבה)',
    );
    assert.equal(
      lessonEvent({ ...input, tutor: { ...tutor, online: false, base_locality: null } }).location,
      'פרונטלי (מרכז)',
    );
    const bare = lessonEvent({ ...input, tutor: null, lessonType: null, note: ' ' });
    assert.equal(bare.location, '');
    assert.equal(bare.title, 'שיעור עם בעל המקצוע · שיעור');
    assert.deepEqual(bare.description.split('\n'), ['שיעור עם בעל המקצוע', input.link]);
  });
});

describe('googleCalendarUrl', () => {
  it('builds a TEMPLATE link with encoded text, UTC dates, details and location', () => {
    const e = lessonEvent(input);
    const url = new URL(googleCalendarUrl(e));
    assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/render');
    assert.equal(url.searchParams.get('action'), 'TEMPLATE');
    assert.equal(url.searchParams.get('text'), e.title);
    assert.equal(url.searchParams.get('dates'), '20261214T140000Z/20261214T150000Z');
    assert.equal(url.searchParams.get('details'), e.description);
    assert.equal(url.searchParams.get('location'), e.location);
  });
});
