/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  activeSeries,
  expandSeries,
  mapLessonError,
  occurrenceBlocked,
  occurrenceConflicts,
  outsideHours,
  seriesEndDay,
  studentLessons,
  tutorStudentError,
  zonedToUtc,
  type LessonEntry,
  type LessonSeries,
} from '../../src/lib/domain.ts';

// 2026-01-05 is a Monday (weekday 1).
const MON = '2026-01-05';
const series = (patch: Partial<LessonSeries> = {}): LessonSeries => ({
  id: 's1',
  tutor_id: 't1',
  tutor_student_id: 'st1',
  weekday: 1,
  start_min: 16 * 60,
  minutes: 60,
  lesson_type_id: null,
  first_day: MON,
  last_day: null,
  ...patch,
});
const entry = (patch: Partial<LessonEntry>): LessonEntry => ({
  id: 'e',
  series_id: 's1',
  occurrence_day: MON,
  cancelled: false,
  moved_to: null,
  note: '',
  ...patch,
});
const at = (day: string, minutes: number) => zonedToUtc(day, minutes).toISOString();

describe('expandSeries', () => {
  it('yields one lesson per week between first_day and last_day', () => {
    const out = expandSeries([series({ last_day: '2026-01-19' })], [], [], '2026-01-01', '2026-02-28');
    assert.deepEqual(
      out.map((o) => o.day),
      ['2026-01-05', '2026-01-12', '2026-01-19'],
    );
    assert.equal(out[0].start, at(MON, 960));
    assert.equal(out[0].end, at(MON, 1020));
    assert.equal(out[0].studentId, 'st1');
  });

  it('respects the window and a first_day that is not on the weekday', () => {
    const out = expandSeries([series({ first_day: '2026-01-07' })], [], [], '2026-01-01', '2026-01-20');
    assert.deepEqual(
      out.map((o) => o.day),
      ['2026-01-12', '2026-01-19'],
    );
  });

  it('marks cancelled lessons and carries notes', () => {
    const out = expandSeries(
      [series()],
      [entry({ occurrence_day: '2026-01-12', cancelled: true }), entry({ occurrence_day: MON, note: 'שברים' })],
      [],
      MON,
      '2026-01-12',
    );
    assert.deepEqual(
      out.map((o) => [o.day, o.cancelled, o.note]),
      [
        [MON, false, 'שברים'],
        ['2026-01-12', true, ''],
      ],
    );
  });

  it('shows a moved lesson on the day it moved to, keyed by its scheduled day', () => {
    const moved = at('2026-01-14', 18 * 60);
    const entries = [entry({ occurrence_day: '2026-01-12', moved_to: moved })];
    const week = expandSeries([series()], entries, [], '2026-01-11', '2026-01-17');
    assert.equal(week.length, 1);
    assert.deepEqual([week[0].day, week[0].start, week[0].moved], ['2026-01-12', moved, true]);
    // Not on the scheduled day any more.
    assert.deepEqual(expandSeries([series()], entries, [], '2026-01-12', '2026-01-12'), []);
    // A move outside the series' days is ignored.
    const ended = series({ last_day: MON });
    assert.deepEqual(expandSeries([ended], entries, [], '2026-01-11', '2026-01-17'), []);
  });

  it('skips days off but keeps a lesson moved onto one', () => {
    const off = [{ first_day: '2026-01-12', last_day: '2026-01-14' }];
    assert.deepEqual(
      expandSeries([series()], [], off, MON, '2026-01-19').map((o) => o.day),
      [MON, '2026-01-19'],
    );
    const moved = at('2026-01-13', 9 * 60);
    const out = expandSeries([series()], [entry({ occurrence_day: MON, moved_to: moved })], off, MON, '2026-01-19');
    assert.deepEqual(
      out.map((o) => o.start),
      [moved, at('2026-01-19', 960)],
    );
  });

  it('a lesson ending at 24:00 ends at the next local midnight', () => {
    const [o] = expandSeries([series({ start_min: 23 * 60, minutes: 60 })], [], [], MON, MON);
    assert.equal(o.end, at('2026-01-06', 0));
  });
});

describe('conflicts', () => {
  const lesson = { start: at(MON, 960), end: at(MON, 1020) };

  it('blocks the lesson plus the buffer', () => {
    assert.deepEqual(occurrenceBlocked(lesson, 15), { start: lesson.start, end: at(MON, 1035) });
  });

  it('flags bookings and lessons inside the candidate plus buffer, not those after it', () => {
    const busy = [
      { start: at(MON, 1020), end: at(MON, 1080) }, // starts when the lesson ends
      { start: at(MON, 1040), end: at(MON, 1100) },
      { start: at(MON, 900), end: at(MON, 960) }, // ends when the lesson starts
      { start: at(MON, 990), end: at(MON, 1050), status: 'cancelled' as const },
    ];
    assert.deepEqual(occurrenceConflicts({ start: lesson.start, minutes: 60 }, 0, busy), []);
    assert.deepEqual(occurrenceConflicts({ start: lesson.start, minutes: 60 }, 15, busy), [busy[0]]);
    assert.deepEqual(occurrenceConflicts({ start: lesson.start, minutes: 60 }, 30, busy), [busy[0], busy[1]]);
  });

  it('outsideHours needs one weekly range on the weekday that holds the whole lesson', () => {
    const rules = [{ weekday: 1, start_min: 14 * 60, end_min: 18 * 60 }];
    assert.equal(outsideHours(1, 16 * 60, 60, rules), false);
    assert.equal(outsideHours(1, 17 * 60 + 30, 60, rules), true);
    assert.equal(outsideHours(2, 16 * 60, 60, rules), true);
  });
});

describe('studentLessons', () => {
  it('splits upcoming (soonest first) from past (newest first); a lesson in progress is upcoming', () => {
    const all = expandSeries([series()], [entry({ occurrence_day: '2026-01-12', cancelled: true })], [], MON, '2026-02-02');
    const now = new Date(at('2026-01-19', 16 * 60 + 30));
    const { upcoming, past } = studentLessons(all, now);
    assert.deepEqual(
      upcoming.map((o) => o.day),
      ['2026-01-19', '2026-01-26', '2026-02-02'],
    );
    assert.deepEqual(
      past.map((o) => [o.day, o.cancelled]),
      [
        ['2026-01-12', true],
        [MON, false],
      ],
    );
  });

  it('seriesEndDay keeps today only once today’s lesson has started', () => {
    const s = series();
    assert.equal(seriesEndDay(s, new Date(at('2026-01-12', 15 * 60))), '2026-01-11');
    assert.equal(seriesEndDay(s, new Date(at('2026-01-12', 16 * 60))), '2026-01-12');
    assert.equal(seriesEndDay(s, new Date(at('2026-01-13', 9 * 60))), '2026-01-12');
  });

  it('activeSeries keeps open and not yet ended series', () => {
    const list = [series({ id: 'a' }), series({ id: 'b', last_day: '2026-01-10' }), series({ id: 'c', last_day: '2026-01-12' })];
    assert.deepEqual(
      activeSeries(list, '2026-01-12').map((s) => s.id),
      ['a', 'c'],
    );
  });
});

describe('tutorStudentError', () => {
  const base = { name: ' נועה ', phone: '', parent_name: '', parent_phone: '' };

  it('trims, keeps empty phones null and normalizes Israeli mobiles', () => {
    assert.deepEqual(tutorStudentError(base), {
      fields: { name: 'נועה', phone: null, parent_name: '', parent_phone: null },
    });
    const out = tutorStudentError({ ...base, phone: '050-123 4567', parent_name: ' דנה', parent_phone: '+972521234567' });
    assert.deepEqual(out, {
      fields: { name: 'נועה', phone: '+972501234567', parent_name: 'דנה', parent_phone: '+972521234567' },
    });
  });

  it('rejects an empty or long name and a bad phone, naming the field', () => {
    assert.equal((tutorStudentError({ ...base, name: '  ' }) as { field: string }).field, 'name');
    assert.equal((tutorStudentError({ ...base, name: 'א'.repeat(61) }) as { field: string }).field, 'name');
    assert.equal((tutorStudentError({ ...base, parent_name: 'א'.repeat(61) }) as { field: string }).field, 'parent_name');
    assert.equal((tutorStudentError({ ...base, parent_phone: '03-1234567' }) as { field: string }).field, 'parent_phone');
  });

  it('maps server errors to Hebrew', () => {
    assert.match(mapLessonError('lesson conflict'), /חופף/);
    assert.match(mapLessonError('series not found'), /לא נמצא/);
    assert.match(mapLessonError('boom'), /נסו שוב/);
  });
});

describe('copy', () => {
  // Gender-neutral copy without slash forms such as "תלמיד/ה".
  const files = [
    'src/app/tutor-students.tsx',
    'src/app/tutor-student.tsx',
    'src/components/OccurrenceCard.tsx',
    'src/components/SeriesSheet.tsx',
    'src/components/MoveOccurrenceSheet.tsx',
    'src/components/LessonNoteSheet.tsx',
    'src/components/TutorStudentSheet.tsx',
  ];
  const domain = readFileSync('src/lib/domain.ts', 'utf8');
  const sources = [
    ...files.map((f) => [f, readFileSync(f, 'utf8')] as const),
    ['domain.ts (regular students)', domain.slice(domain.indexOf('// Regular students (migration 0052)'))] as const,
  ];

  it('has no slash inside Hebrew text', () => {
    for (const [name, text] of sources) {
      for (const run of text.match(/[֐-׿][^<>{}'"`\n]*/g) ?? []) {
        assert.ok(!run.includes('/'), `${name}: ${run}`);
      }
    }
  });

  it('names no payment method', () => {
    for (const [name, text] of sources) {
      assert.doesNotMatch(text, /Bit|PayBox|תשלום|מזומן/, name);
    }
  });
});
