/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildIcs,
  googleCalendarUrl,
  icsDataUrl,
  icsEscape,
  icsFileName,
  icsFold,
  icsUtc,
  lessonEvent,
  type LessonEventInput,
} from '../../src/lib/calendar.ts';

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
  id: 'b1',
  starts_at: '2026-12-14T14:00:00.000Z',
  ends_at: '2026-12-14T15:00:00.000Z',
  note: 'פרק 3, משוואות',
  lessonType: 'שיעור מתמטיקה',
  viewer: 'student',
  tutor,
  link: 'https://example.com/mifgash/tutor?id=t1',
};
const octets = (s: string) => new TextEncoder().encode(s).length;

describe('icsUtc', () => {
  it('formats an instant as basic UTC with Z', () => {
    assert.equal(icsUtc(new Date('2026-12-14T14:05:09.123Z')), '20261214T140509Z');
  });
});

describe('icsEscape', () => {
  it('escapes backslash, semicolon, comma and every newline form', () => {
    assert.equal(icsEscape('a\\b;c,d\ne\r\nf\rg'), 'a\\\\b\\;c\\,d\\ne\\nf\\ng');
  });
});

describe('icsFold', () => {
  it('keeps short lines and folds long ones at 75 octets without splitting a letter', () => {
    assert.equal(icsFold('SUMMARY:short'), 'SUMMARY:short');
    const long = `SUMMARY:${'א'.repeat(100)}`;
    const folded = icsFold(long);
    const parts = folded.split('\r\n');
    assert.ok(parts.length > 1);
    for (const p of parts) assert.ok(octets(p) <= 75, `${octets(p)} octets`);
    for (const p of parts.slice(1)) assert.ok(p.startsWith(' '));
    assert.equal(parts.map((p, i) => (i ? p.slice(1) : p)).join(''), long);
  });
});

describe('buildIcs', () => {
  const ics = buildIcs(lessonEvent(input), new Date('2026-12-12T10:00:00Z'));
  it('uses CRLF everywhere and ends with CRLF', () => {
    assert.ok(ics.endsWith('\r\n'));
    assert.equal(ics.replace(/\r\n/g, '').includes('\n'), false);
    assert.equal(ics.includes('\r\r'), false);
  });
  it('has one VEVENT with UTC times, UID, stamp and escaped text', () => {
    const unfolded = ics.replace(/\r\n /g, '');
    assert.match(unfolded, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
    assert.match(unfolded, /\r\nUID:b1@mifgash\r\n/);
    assert.match(unfolded, /\r\nDTSTAMP:20261212T100000Z\r\n/);
    assert.match(unfolded, /\r\nDTSTART:20261214T140000Z\r\nDTEND:20261214T150000Z\r\n/);
    assert.match(unfolded, /\r\nSUMMARY:שיעור עם דנה כהן · שיעור מתמטיקה\r\n/);
    assert.match(unfolded, /DESCRIPTION:.*הערה: פרק 3\\, משוואות\\n/);
    assert.match(unfolded, /\r\nLOCATION:אונליין או פרונטלי \(מרכז\)\\, בתיאום עם המורה\r\n/);
    assert.match(unfolded, /END:VEVENT\r\nEND:VCALENDAR\r\n$/);
  });
  it('round-trips through a data URL', () => {
    const url = icsDataUrl(ics);
    assert.ok(url.startsWith('data:text/calendar;charset=utf-8,'));
    assert.equal(decodeURIComponent(url.slice(url.indexOf(',') + 1)), ics);
  });
});

describe('lessonEvent', () => {
  it('gives the student the tutor name, contact, note and page link', () => {
    const e = lessonEvent(input);
    assert.equal(e.uid, 'b1@mifgash');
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
    assert.equal(bare.title, 'שיעור עם המורה · שיעור');
    assert.deepEqual(bare.description.split('\n'), ['שיעור עם המורה', input.link]);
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

describe('icsFileName', () => {
  it('uses the Israel-time start, ASCII only, ending in .ics', () => {
    const event = {
      uid: 'x',
      start: new Date('2026-12-14T14:00:00Z'),
      end: new Date('2026-12-14T15:00:00Z'),
      title: 'שיעור',
      description: '',
      location: '',
    };
    const name = icsFileName(event);
    assert.equal(name, 'mifgash-lesson-2026-12-14-1600.ics');
    assert.match(name, /^[\x20-\x7e]+\.ics$/);
    assert.equal(
      icsFileName({ ...event, start: new Date('2026-07-01T21:30:00Z') }),
      'mifgash-lesson-2026-07-02-0030.ics',
    );
  });
});
