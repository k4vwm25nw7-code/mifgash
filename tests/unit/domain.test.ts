/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  addDays,
  BAGRUT_UNITS,
  averageRating,
  bagrutSubjectsWithUnitChoice,
  bagrutUnitToken,
  formatBagrutUnitsRange,
  formatTutorSubjectLine,
  tutorSubjectsDisplayLine,
  preferSubjects,
  bidiPlaceName,
  publicBio,
  serviceDisplayName,
  fromPriceLabel,
  bookingApprovalLine,
  accountDisplayName,
  ownStudentProfileId,
  pruneBagrutUnits,
  busyWindow,
  canReview,
  canStudentCancel,
  canTransition,
  computeSlots,
  countLabel,
  coverCrop,
  DOMAINS,
  accountPhoneField,
  formatIsraeliPhone,
  gridHours,
  isAllowedImageType,
  jerusalemDay,
  jerusalemParts,
  keepFilter,
  LEVELS,
  levelsOf,
  MUSIC_LEVELS,
  FITNESS_LEVELS,
  LEGACY_LEVEL_RENAMES,
  renameLegacyLevels,
  MUSIC_SUBJECTS,
  parseDay,
  parseTimeOfDay,
  pickSummary,
  POPULAR_SUBJECTS,
  REGIONS,
  SUBJECTS,
  subjectLevelError,
  subjectsOf,
  normalizeEmail,
  normalizeIsraeliPhone,
  accountLabel,
  bookingNoteLabel,
  bookingRequestSent,
  bookingConfirmedLine,
  canApproveTutor,
  paymentLinkTitle,
  proDefinite,
  reschedulePendingCopy,
  TUTOR_CONTACT_REQUIRED,
  tutorContactError,
  normalizePaymentUrl,
  optionalPaymentUrl,
  parseTutorPayment,
  paymentLines,
  visiblePaymentUrl,
  pgArrayLiteral,
  slotCovered,
  toggleFilter,
  tutorDomains,
  tutorQueryFilters,
  tutorShareUrl,
  validateBooking,
  expandTutorId,
  isUuid,
  lessonHistory,
  shortTutorId,
  shortTutorUrl,
  formatIls,
  formatMonthTitle,
  israelMonth,
  monthBounds,
  openLessonsNote,
  shiftMonth,
  tutorMonthStats,
  type MonthStatsBooking,
  type MonthStatsOccurrence,
  upcomingReminder,
  shareProfileLinkHint,
  validateSettings,
  weekdayOf,
  whatsappLink,
  zonedToUtc,
  type SlotInput,
  bookingStudentLabel,
  bookingStudentName,
  deleteAccountConfirmOk,
  showDeletedTutorLabel,
  activeFilterCount,
  formatModeParam,
  hasActiveFilters,
  parseModeParam,
  browseRole,
  teachingModesSummary,
  toggleTeachingMode,
  lessonMarkChoices,
  paidLabel,
  shownLessonMark,
  tutorReadinessLabels,
  availabilitySetupTitle,
  hiddenFromSearch,
  bayesRating,
  recommendScore,
  sortTutors,
  reviewerName,
  reviewTargets,
  type TutorStats,
} from '../../src/lib/domain.ts';

describe('constants', () => {
  it('has the 8 regions, 5 academic levels and 15 subjects from the spec', () => {
    assert.equal(REGIONS.length, 8);
    assert.equal(LEVELS.length, 6);
    assert.deepEqual(LEVELS, ['יסודי', 'חטיבת ביניים', 'תיכון', 'בגרויות', 'פסיכומטרי', 'השכלה גבוהה']);
    assert.equal(SUBJECTS.length, 15);
    assert.deepEqual(SUBJECTS, [
      'מתמטיקה',
      'אנגלית',
      'לשון',
      'פיזיקה',
      'כימיה',
      'ביולוגיה',
      'היסטוריה',
      'תנ"ך',
      'מדעי המחשב',
      'אזרחות',
      'ספרות',
      'ערבית',
      'פסיכומטרי כמותי',
      'פסיכומטרי מילולי',
      'אמירנט',
    ]);
  });
  it('adds 10 instruments, 3 music levels and the music domain', () => {
    assert.deepEqual(MUSIC_SUBJECTS, [
      'גיטרה',
      'פסנתר',
      'שירה',
      'תופים',
      'כינור',
      'גיטרה בס',
      'יוקולילי',
      'סקסופון',
      'חליל',
      'תאוריה מוזיקלית',
    ]);
    assert.deepEqual(MUSIC_LEVELS, ['מתחילים', 'מתקדמים', 'מקצוענים']);
    assert.deepEqual(DOMAINS, { academic: 'לימודים', music: 'מוזיקה', fitness: 'ספורט' });
    assert.equal(SUBJECTS.length, 15);
    assert.equal(LEVELS.length, 6);
  });
});

describe('domain vocabulary', () => {
  it('lists each domain on its own', () => {
    assert.deepEqual(subjectsOf('academic'), SUBJECTS);
    assert.deepEqual(subjectsOf('music'), MUSIC_SUBJECTS);
    assert.deepEqual(levelsOf('academic'), LEVELS);
    assert.deepEqual(levelsOf('music'), MUSIC_LEVELS);
  });
  it('keeps the popular subjects short and inside the vocabulary', () => {
    assert.ok(POPULAR_SUBJECTS.length <= 8);
    const all: readonly string[] = [...SUBJECTS, ...MUSIC_SUBJECTS];
    for (const s of POPULAR_SUBJECTS) assert.ok(all.includes(s), s);
  });
  it('reports the domains a tutor actually teaches', () => {
    assert.deepEqual(tutorDomains([]), []);
    assert.deepEqual(tutorDomains(['מתמטיקה']), ['academic']);
    assert.deepEqual(tutorDomains(['גיטרה']), ['music']);
    assert.deepEqual(tutorDomains(['גיטרה', 'מתמטיקה']), ['academic', 'music']);
    assert.deepEqual(tutorDomains(['לא קיים']), []);
    assert.deepEqual(tutorDomains(['לא קיים', 'פסנתר']), ['music']);
  });
  it('accepts a consistent academic, music or mixed selection', () => {
    assert.equal(subjectLevelError(['מתמטיקה'], ['בגרויות']), null);
    assert.equal(subjectLevelError(['גיטרה', 'יוקולילי'], ['מתחילים']), null);
    assert.equal(subjectLevelError(['מתמטיקה', 'פסנתר'], ['יסודי', 'מתקדמים']), null);
  });
  it('requires a subject, and only known subjects and levels', () => {
    assert.equal(subjectLevelError([], []), 'יש לבחור לפחות מקצוע אחד');
    assert.equal(subjectLevelError([], ['מתחילים']), 'יש לבחור לפחות מקצוע אחד');
    assert.equal(subjectLevelError(['גיטרה', 'לא קיים'], ['מתחילים']), 'יש מקצוע שאינו ברשימה');
    assert.equal(subjectLevelError(['פסנתר'], ['מתחילים', 'לא קיים']), 'יש שלב שאינו ברשימה');
  });
  it('requires a level for each taught domain and a subject for each chosen level', () => {
    assert.equal(subjectLevelError(['מתמטיקה'], []), 'יש לבחור לפחות שלב אחד');
    assert.equal(subjectLevelError(['גיטרה'], []), 'יש לבחור לפחות רמת נגינה אחת');
    assert.equal(subjectLevelError(['גיטרה'], ['יסודי']), 'יש לבחור לפחות רמת נגינה אחת');
    assert.equal(subjectLevelError(['מתמטיקה', 'פסנתר'], ['בגרויות']), 'יש לבחור לפחות רמת נגינה אחת');
    assert.equal(subjectLevelError(['גיטרה'], ['מתחילים', 'בגרויות']), 'נבחר שלב בלי מקצוע');
    assert.equal(subjectLevelError(['מתמטיקה'], ['בגרויות', 'מתקדמים']), 'נבחרה רמת נגינה בלי כלי נגינה');
  });
});

describe('pgArrayLiteral', () => {
  it('quotes every element', () => {
    assert.equal(pgArrayLiteral(['מתמטיקה']), '{"מתמטיקה"}');
    assert.equal(pgArrayLiteral(['תל אביב', 'a,b']), '{"תל אביב","a,b"}');
  });
  it('escapes quotes and backslashes', () => {
    assert.equal(pgArrayLiteral(['תנ"ך']), '{"תנ\\"ך"}');
    assert.equal(pgArrayLiteral(['a\\b']), '{"a\\\\b"}');
  });
});

describe('tutorQueryFilters', () => {
  it('returns no filters when nothing is selected', () => {
    assert.deepEqual(tutorQueryFilters({}), []);
  });
  it('uses overlap for a single level and subject', () => {
    assert.deepEqual(tutorQueryFilters({ levels: ['בגרויות'], subjects: ['תנ"ך'] }), [
      { column: 'levels', operator: 'ov', value: '{"בגרויות"}' },
      { column: 'subjects', operator: 'ov', value: '{"תנ\\"ך"}' },
    ]);
  });
  it('matches any of several subjects (OR) with one overlap', () => {
    assert.deepEqual(tutorQueryFilters({ subjects: ['מתמטיקה', 'פיזיקה'] }), [
      { column: 'subjects', operator: 'ov', value: '{"מתמטיקה","פיזיקה"}' },
    ]);
  });
  it('matches any of several levels (OR) with one overlap', () => {
    assert.deepEqual(tutorQueryFilters({ levels: ['בגרויות', 'השכלה גבוהה'] }), [
      { column: 'levels', operator: 'ov', value: '{"בגרויות","השכלה גבוהה"}' },
    ]);
  });
  it('ANDs the subjects overlap with the levels overlap', () => {
    assert.deepEqual(tutorQueryFilters({ subjects: ['מתמטיקה', 'גיטרה'], levels: ['יסודי', 'מתחילים'] }), [
      { column: 'levels', operator: 'ov', value: '{"יסודי","מתחילים"}' },
      { column: 'subjects', operator: 'ov', value: '{"מתמטיקה","גיטרה"}' },
    ]);
  });
  it('treats empty subject and level lists as no filter', () => {
    assert.deepEqual(tutorQueryFilters({ subjects: [], levels: [] }), []);
  });
  it('filters by teaching mode', () => {
    assert.deepEqual(tutorQueryFilters({ mode: 'online' }), [{ column: 'online', operator: 'eq', value: 'true' }]);
    assert.deepEqual(tutorQueryFilters({ mode: 'in_person' }), [
      { column: 'in_person', operator: 'eq', value: 'true' },
    ]);
  });
  it('caps the price inclusively', () => {
    assert.deepEqual(tutorQueryFilters({ maxPrice: 150 }), [{ column: 'price_ils', operator: 'lte', value: '150' }]);
  });
  it('combines all filters', () => {
    assert.equal(
      tutorQueryFilters({ locality: 8600, levels: ['יסודי'], subjects: ['מתמטיקה'], mode: 'in_person', maxPrice: 1 })
        .length,
      5,
    );
  });
  it('a locality admits tutors who travel there in person, or teach online', () => {
    assert.deepEqual(tutorQueryFilters({ locality: 8600 }), [
      { or: 'online.is.true,and(in_person.is.true,coverage_locality_ids.cs.{8600})' },
    ]);
  });
  it('a locality with in-person mode requires coverage', () => {
    assert.deepEqual(tutorQueryFilters({ locality: 8600, mode: 'in_person' }), [
      { column: 'in_person', operator: 'eq', value: 'true' },
      { column: 'coverage_locality_ids', operator: 'cs', value: '{8600}' },
    ]);
  });
  it('online mode ignores the locality', () => {
    assert.deepEqual(tutorQueryFilters({ locality: 8600, mode: 'online' }), [
      { column: 'online', operator: 'eq', value: 'true' },
    ]);
  });
  it('matches any of several modes, and only the in-person ones need coverage', () => {
    assert.deepEqual(tutorQueryFilters({ mode: ['online', 'at_home'] }), [
      { or: 'online.is.true,at_home.is.true' },
    ]);
    assert.deepEqual(tutorQueryFilters({ mode: ['online', 'at_home'], locality: 8600 }), [
      { or: 'online.is.true,and(at_home.is.true,coverage_locality_ids.cs.{8600})' },
    ]);
    assert.deepEqual(tutorQueryFilters({ mode: ['in_person', 'at_home'], locality: 8600 }), [
      {
        or: 'and(in_person.is.true,coverage_locality_ids.cs.{8600}),and(at_home.is.true,coverage_locality_ids.cs.{8600})',
      },
    ]);
    assert.deepEqual(tutorQueryFilters({ mode: ['online'] }), tutorQueryFilters({ mode: 'online' }));
    assert.deepEqual(tutorQueryFilters({ mode: [], locality: 8600 }), tutorQueryFilters({ locality: 8600 }));
  });
  it('toggles location picks around הכול and keeps URL values compatible', () => {
    assert.equal(toggleTeachingMode(['online', 'at_home'], 'all'), undefined);
    assert.deepEqual(toggleTeachingMode(undefined, 'online'), ['online']);
    assert.deepEqual(toggleTeachingMode('online', 'at_home'), ['online', 'at_home']);
    assert.deepEqual(toggleTeachingMode(['online', 'at_home'], 'online'), ['at_home']);
    assert.equal(toggleTeachingMode(['at_home'], 'at_home'), undefined);
    assert.equal(teachingModesSummary(undefined), 'הכול');
    assert.equal(teachingModesSummary(['online', 'at_home'], 'fitness'), 'אונליין, אצל המאמן');
    assert.equal(teachingModesSummary(['at_home'], 'academic'), 'אצל המורה');
    assert.equal(teachingModesSummary(['at_home']), 'אצל בעל המקצוע');
    assert.deepEqual(browseRole(undefined), { pro: 'בעל מקצוע', pros: 'בעלי מקצוע' });
    assert.deepEqual(browseRole('music'), { pro: 'מורה', pros: 'מורים' });
    assert.deepEqual(browseRole('fitness'), { pro: 'מאמן', pros: 'מאמנים' });
    assert.equal(hasActiveFilters({ mode: [] }), false);
    assert.equal(activeFilterCount({ mode: ['online', 'at_home'], domain: 'fitness' }), 2);
    assert.deepEqual(parseModeParam('online'), ['online']);
    assert.deepEqual(parseModeParam('at_home,online'), ['online', 'at_home']);
    assert.deepEqual(parseModeParam(['online', 'at_home']), ['online', 'at_home']);
    assert.equal(parseModeParam('studio'), undefined);
    assert.equal(formatModeParam(['at_home', 'online']), 'online,at_home');
    assert.equal(formatModeParam('online'), 'online');
    assert.equal(formatModeParam(undefined), undefined);
  });
  it('a locality keeps OR within and AND across subjects and levels', () => {
    assert.deepEqual(tutorQueryFilters({ locality: 3000, subjects: ['מתמטיקה', 'גיטרה'], levels: ['יסודי', 'מתחילים'] }), [
      { column: 'levels', operator: 'ov', value: '{"יסודי","מתחילים"}' },
      { column: 'subjects', operator: 'ov', value: '{"מתמטיקה","גיטרה"}' },
      { or: 'online.is.true,and(in_person.is.true,coverage_locality_ids.cs.{3000})' },
    ]);
  });
  it('overlaps the domain subject list and combines with the other filters', () => {
    assert.deepEqual(tutorQueryFilters({ domain: 'music' }), [
      { column: 'subjects', operator: 'ov', value: pgArrayLiteral(MUSIC_SUBJECTS) },
    ]);
    assert.deepEqual(tutorQueryFilters({ domain: 'academic' }), [
      { column: 'subjects', operator: 'ov', value: pgArrayLiteral(SUBJECTS) },
    ]);
    const combined = tutorQueryFilters({
      domain: 'academic',
      locality: 8600,
      levels: ['יסודי'],
      subjects: ['מתמטיקה', 'פיזיקה'],
      mode: 'online',
      maxPrice: 1,
    });
    assert.deepEqual(
      combined,
      [
        { column: 'subjects', operator: 'ov', value: pgArrayLiteral(SUBJECTS) },
        { column: 'levels', operator: 'ov', value: '{"יסודי"}' },
        { column: 'subjects', operator: 'ov', value: pgArrayLiteral(['מתמטיקה', 'פיזיקה']) },
        { column: 'online', operator: 'eq', value: 'true' },
        { column: 'price_ils', operator: 'lte', value: '1' },
      ],
    );
  });
  it('filters bagrut units per subject with overlap or no declaration', () => {
    assert.deepEqual(
      tutorQueryFilters({
        levels: ['בגרויות'],
        subjects: ['מתמטיקה'],
        units: ['מתמטיקה:4', 'מתמטיקה:5'],
      }),
      [
        { column: 'levels', operator: 'ov', value: '{"בגרויות"}' },
        { column: 'subjects', operator: 'ov', value: '{"מתמטיקה"}' },
        {
          or: 'bagrut_units.ov.{"מתמטיקה:4","מתמטיקה:5"},bagrut_units.not.ov.{"מתמטיקה:3","מתמטיקה:4","מתמטיקה:5"}',
        },
      ],
    );
  });
  it('ignores unit filters without בגרויות', () => {
    assert.deepEqual(tutorQueryFilters({ subjects: ['מתמטיקה'], units: ['מתמטיקה:4'] }), [
      { column: 'subjects', operator: 'ov', value: '{"מתמטיקה"}' },
    ]);
  });
});

describe('bagrut units', () => {
  it('maps MOE tracks and skips psychometric subjects', () => {
    assert.deepEqual(BAGRUT_UNITS['מתמטיקה'], [3, 4, 5]);
    assert.deepEqual(BAGRUT_UNITS['פסיכומטרי כמותי'], []);
    assert.deepEqual(bagrutSubjectsWithUnitChoice(['מתמטיקה', 'לשון', 'פיזיקה']), ['מתמטיקה']);
  });
  it('formats contiguous and non-contiguous ranges', () => {
    assert.equal(formatBagrutUnitsRange([4, 5]), '4–5 יח׳');
    assert.equal(formatBagrutUnitsRange([3, 5]), '3, 5 יח׳');
  });
  it('prunes tokens when subject or בגרויות is removed', () => {
    const units = ['מתמטיקה:4', 'אנגלית:5'];
    assert.deepEqual(pruneBagrutUnits(units, ['מתמטיקה'], ['בגרויות']), ['מתמטיקה:4']);
    assert.equal(pruneBagrutUnits(units, ['מתמטיקה', 'אנגלית'], ['יסודי']), undefined);
    assert.deepEqual(pruneBagrutUnits(units, ['אנגלית'], ['בגרויות']), ['אנגלית:5']);
  });
  it('enriches a subject line when units are stored', () => {
    assert.equal(formatTutorSubjectLine('מתמטיקה', [bagrutUnitToken('מתמטיקה', 4)]), 'מתמטיקה · 4 יח׳');
    assert.equal(formatTutorSubjectLine('מתמטיקה', []), 'מתמטיקה');
  });
});

describe('multi-select filter picks', () => {
  it('toggleFilter adds and removes a pick; no picks left is no filter', () => {
    assert.deepEqual(toggleFilter(undefined, 'מתמטיקה'), ['מתמטיקה']);
    assert.deepEqual(toggleFilter(['מתמטיקה'], 'פיזיקה'), ['מתמטיקה', 'פיזיקה']);
    assert.deepEqual(toggleFilter(['מתמטיקה', 'פיזיקה'], 'מתמטיקה'), ['פיזיקה']);
    assert.equal(toggleFilter(['פיזיקה'], 'פיזיקה'), undefined);
  });
  it('keepFilter drops only the picks outside the group', () => {
    assert.deepEqual(keepFilter(['מתמטיקה', 'גיטרה', 'פיזיקה'], SUBJECTS), ['מתמטיקה', 'פיזיקה']);
    assert.deepEqual(keepFilter(['השכלה גבוהה', 'מתחילים'], MUSIC_LEVELS), ['מתחילים']);
    assert.equal(keepFilter(['גיטרה'], SUBJECTS), undefined);
    assert.equal(keepFilter(undefined, SUBJECTS), undefined);
  });
  it('pickSummary shows the first pick and the count of the rest', () => {
    assert.equal(pickSummary(['מתמטיקה']), 'מתמטיקה');
    assert.equal(pickSummary(['מתמטיקה', 'פיזיקה']), 'מתמטיקה \u2066+1\u2069');
    assert.equal(pickSummary(['יסודי', 'בגרויות', 'השכלה גבוהה']), 'יסודי \u2066+2\u2069');
  });
});

describe('subject vocabulary migration', () => {
  const sql0009 = readFileSync(
    new URL('../../supabase/migrations/0009_subject_level_vocabulary.sql', import.meta.url),
    'utf8',
  );
  const sql0011 = readFileSync(
    new URL('../../supabase/migrations/0011_higher_education_level.sql', import.meta.url),
    'utf8',
  );
  const sql0019 = readFileSync(
    new URL('../../supabase/migrations/0019_rename_psychometric_english_amirnet.sql', import.meta.url),
    'utf8',
  );

  function literals(sql: string, constraint: string): string[] {
    const at = sql.indexOf(`constraint ${constraint}`);
    assert.ok(at >= 0, constraint);
    const arrayAt = sql.indexOf('array[', at);
    const end = sql.indexOf(']', arrayAt);
    assert.ok(arrayAt > at && end > arrayAt, constraint);
    return [...sql.slice(arrayAt, end).matchAll(/'([^']*)'/g)].map((match) => match[1]);
  }

  it('checks the same subjects and levels as domain.ts, and leaves RLS alone', () => {
    assert.deepEqual(literals(sql0019, 'tutors_subjects_check'), [...SUBJECTS, ...MUSIC_SUBJECTS]);
    // Music levels before 0055 renamed them (renameLegacyLevels).
    assert.deepEqual(literals(sql0011, 'tutors_levels_check'), [
      ...LEVELS.filter((l) => l !== 'תיכון'),
      'מתחילים',
      'ממשיכים',
      'מתקדמים',
    ]);
    assert.equal(/not valid/i.test(sql0019), false);
    assert.equal(/create policy|grant |enable row level security/i.test(sql0009), false);
    assert.equal(/create policy|grant |enable row level security/i.test(sql0011), false);
    assert.equal(/create policy|grant |enable row level security/i.test(sql0019), false);
  });
});

describe('validateBooking', () => {
  it('accepts an empty or short note and rejects one over 500 characters', () => {
    assert.equal(validateBooking({ note: '' }), null);
    assert.equal(validateBooking({ note: 'א'.repeat(500) }), null);
    assert.ok(validateBooking({ note: 'א'.repeat(501) }));
  });
});

describe('normalizePaymentUrl', () => {
  it('accepts https PayBox and Bit links', () => {
    for (const url of [
      'https://payboxapp.com/abc',
      'https://links.payboxapp.com/xyz123',
      'https://bit.co.il/pay/1',
      'https://www.bit.co.il/x',
      'https://bitpay.co.il/app/me/abc',
      'https://www.bitpay.co.il/app/me/abc?x=1',
    ]) {
      assert.deepEqual(normalizePaymentUrl(url), { url }, url);
    }
  });
  it('normalizes uppercase scheme and host so the database check accepts it', () => {
    assert.deepEqual(normalizePaymentUrl(' HTTPS://PayBoxApp.com/Abc '), { url: 'https://payboxapp.com/Abc' });
  });
  it('rejects http, lookalike hosts, userinfo and backslash tricks', () => {
    for (const url of [
      'http://payboxapp.com/abc',
      'https://evilpaybox.com/abc',
      'https://evilpayboxapp.com/abc',
      'https://bit.co.il.evil.com/x',
      'https://payboxapp.com.evil.com/',
      'https://payboxapp.com@evil.com/',
      'https://user@payboxapp.com/',
      'https://evil.com\\.payboxapp.com/',
      'https://evil.com\\@payboxapp.com/',
      'https://example.com/?u=payboxapp.com',
      'javascript:alert(1)',
      'payboxapp.com/abc',
      '',
    ]) {
      assert.ok('error' in normalizePaymentUrl(url), url);
    }
  });
});

describe('optional payment link', () => {
  it('treats an empty payment link as no link', () => {
    assert.deepEqual(optionalPaymentUrl(''), { url: null });
    assert.deepEqual(optionalPaymentUrl('   '), { url: null });
  });
  it('still validates a link that was entered', () => {
    assert.deepEqual(optionalPaymentUrl('https://payboxapp.com/abc'), { url: 'https://payboxapp.com/abc' });
    assert.ok('error' in optionalPaymentUrl('https://example.com/pay'));
  });
  it('shows the student nothing when the tutor has no payment link', () => {
    assert.equal(visiblePaymentUrl(null), null);
    assert.equal(visiblePaymentUrl(undefined), null);
    assert.equal(visiblePaymentUrl(''), null);
    assert.equal(visiblePaymentUrl('https://bit.co.il/pay/1'), 'https://bit.co.il/pay/1');
    assert.equal(visiblePaymentUrl('http://bit.co.il/pay/1'), null);
  });
});

describe('tutor payment methods', () => {
  const emptyStored = {
    accepts_bit: false,
    accepts_paybox: false,
    accepts_cash: false,
    payment_phone: null,
    payment_url: null as string | null,
  };

  it('parses flags and phone for save', () => {
    assert.deepEqual(
      parseTutorPayment({ accepts_bit: true, accepts_paybox: false, accepts_cash: false, payment_phone: '050-1111111' }),
      { values: { accepts_bit: true, accepts_paybox: false, accepts_cash: false, payment_phone: '+972501111111' } },
    );
    assert.deepEqual(parseTutorPayment({ accepts_bit: false, accepts_paybox: false, accepts_cash: true, payment_phone: 'bad' }), {
      values: { accepts_bit: false, accepts_paybox: false, accepts_cash: true, payment_phone: null },
    });
    assert.ok('errors' in parseTutorPayment({ accepts_bit: true, accepts_paybox: false, accepts_cash: false, payment_phone: '' }));
  });

  it('builds student-facing payment lines for every combination', () => {
    const phone = '+972501234567';
    assert.deepEqual(paymentLines(emptyStored), {
      methodLines: [],
      cashLine: null,
      paymentUrl: null,
      copyPhone: null,
      showPanel: false,
    });
    const formattedPhone = '\u2066050-1234567\u2069';
    assert.deepEqual(paymentLines({ ...emptyStored, accepts_bit: true, payment_phone: phone }), {
      methodLines: [`Bit למספר ${formattedPhone}`],
      cashLine: null,
      paymentUrl: null,
      copyPhone: phone,
      showPanel: true,
    });
    assert.deepEqual(paymentLines({ ...emptyStored, accepts_paybox: true, payment_phone: phone }), {
      methodLines: [`PayBox למספר ${formattedPhone}`],
      cashLine: null,
      paymentUrl: null,
      copyPhone: phone,
      showPanel: true,
    });
    assert.deepEqual(paymentLines({ ...emptyStored, accepts_bit: true, accepts_paybox: true, payment_phone: phone }), {
      methodLines: [`Bit או PayBox למספר ${formattedPhone}`],
      cashLine: null,
      paymentUrl: null,
      copyPhone: phone,
      showPanel: true,
    });
    assert.deepEqual(paymentLines({ ...emptyStored, accepts_cash: true }), {
      methodLines: [],
      cashLine: 'אפשר לשלם גם במזומן',
      paymentUrl: null,
      copyPhone: null,
      showPanel: true,
    });
    assert.deepEqual(
      paymentLines({ ...emptyStored, accepts_bit: true, payment_phone: phone, payment_url: 'https://payboxapp.com/x' }),
      {
        methodLines: [`Bit למספר ${formattedPhone}`],
        cashLine: null,
        paymentUrl: 'https://payboxapp.com/x',
        copyPhone: phone,
        showPanel: true,
      },
    );
  });
});

describe('canTransition', () => {
  it('allows pending -> confirmed/declined/cancelled and confirmed -> cancelled only', () => {
    const statuses = ['pending', 'confirmed', 'declined', 'cancelled', 'requested', 'accepted'];
    const allowed = new Set(['pending>confirmed', 'pending>declined', 'pending>cancelled', 'confirmed>cancelled']);
    for (const from of statuses) {
      for (const to of statuses) {
        assert.equal(canTransition(from, to), allowed.has(`${from}>${to}`), `${from}>${to}`);
      }
    }
    assert.equal(canTransition('constructor', 'confirmed'), false);
  });
});

describe('Jerusalem time', () => {
  it('maps 16:00 to the right UTC instant across the March 2027 clock change', () => {
    assert.equal(zonedToUtc('2027-03-25', 16 * 60).toISOString(), '2027-03-25T14:00:00.000Z');
    assert.equal(zonedToUtc('2027-03-26', 16 * 60).toISOString(), '2027-03-26T13:00:00.000Z');
  });
  it('maps 16:00 to the right UTC instant across the October 2027 clock change', () => {
    assert.equal(zonedToUtc('2027-10-30', 16 * 60).toISOString(), '2027-10-30T13:00:00.000Z');
    assert.equal(zonedToUtc('2027-10-31', 16 * 60).toISOString(), '2027-10-31T14:00:00.000Z');
  });
  it('round-trips zonedToUtc and jerusalemParts on every grid time of a DST day', () => {
    for (const day of ['2027-03-26', '2027-10-31', '2027-01-15', '2027-07-15']) {
      for (let m = 6 * 60; m < 24 * 60; m += 15) {
        const p = jerusalemParts(zonedToUtc(day, m));
        assert.equal(p.day, day);
        assert.equal(p.hour * 60 + p.minute, m, `${day} ${m}`);
        assert.equal(p.weekday, weekdayOf(day));
      }
    }
  });
  it('maps 24:00 to midnight of the next day', () => {
    assert.equal(jerusalemDay(zonedToUtc('2027-03-26', 24 * 60)), '2027-03-27');
  });
  it('uses the Israeli calendar day, not the UTC one', () => {
    assert.equal(jerusalemDay(new Date('2027-01-14T22:30:00Z')), '2027-01-15');
  });
  it('adds days and finds weekdays (0 = Sunday)', () => {
    assert.equal(addDays('2027-02-27', 2), '2027-03-01');
    assert.equal(weekdayOf('2027-03-26'), 5);
    assert.equal(weekdayOf('2027-10-31'), 0);
  });
});

describe('parseTimeOfDay / parseDay', () => {
  it('accepts grid times between 06:00 and 24:00', () => {
    assert.equal(parseTimeOfDay('06:00'), 360);
    assert.equal(parseTimeOfDay(' 16:45 '), 1005);
    assert.equal(parseTimeOfDay('24:00'), 1440);
  });
  it('rejects off-grid, early, late and malformed times', () => {
    for (const t of ['05:45', '16:10', '24:15', '16:60', '1600', '', 'ab:cd']) assert.equal(parseTimeOfDay(t), null, t);
  });
  it('accepts real dates only', () => {
    assert.equal(parseDay('2027-02-28'), '2027-02-28');
    assert.equal(parseDay('2027-02-29'), null);
    assert.equal(parseDay('28/02/2027'), null);
  });
});

describe('validateSettings', () => {
  const ok = { buffer_min: 0, horizon_days: 30, min_notice_hours: 12, cancel_window_hours: 24, auto_confirm: false };
  it('accepts values inside the limits', () => {
    assert.equal(validateSettings(ok), null);
    assert.equal(validateSettings({ ...ok, buffer_min: 60, horizon_days: 1, min_notice_hours: 0, cancel_window_hours: 72 }), null);
  });
  it('rejects values outside the limits or fractional', () => {
    for (const bad of [{ buffer_min: 61 }, { horizon_days: 0 }, { min_notice_hours: 73 }, { cancel_window_hours: -1 }, { buffer_min: 7.5 }]) {
      assert.ok(validateSettings({ ...ok, ...bad }), JSON.stringify(bad));
    }
  });
});

describe('computeSlots', () => {
  // Sunday 2027-01-10, Israel is UTC+2. "now" is two days earlier.
  const day = '2027-01-10';
  const base: SlotInput = {
    day,
    now: new Date('2027-01-08T08:00:00Z'),
    lessonMinutes: 60,
    rules: [
      { weekday: 0, start_min: 16 * 60, end_min: 18 * 60 },
      { weekday: 0, start_min: 18 * 60 + 30, end_min: 20 * 60 },
      { weekday: 1, start_min: 9 * 60, end_min: 12 * 60 },
    ],
    timeOff: [],
    busy: [],
    settings: { buffer_min: 0, horizon_days: 30, min_notice_hours: 12 },
  };
  const local = (input: SlotInput) =>
    computeSlots(input).map((d) => {
      const p = jerusalemParts(d);
      return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
    });

  it('offers every 15 minutes in each range, with the break as a gap', () => {
    assert.deepEqual(local(base), ['16:00', '16:15', '16:30', '16:45', '17:00', '18:30', '18:45', '19:00']);
  });
  it('returns UTC instants', () => {
    assert.equal(computeSlots(base)[0].toISOString(), '2027-01-10T14:00:00.000Z');
  });
  it('drops a lesson too long to end inside a range', () => {
    assert.deepEqual(local({ ...base, lessonMinutes: 90 }), ['16:00', '16:15', '16:30', '18:30']);
    assert.deepEqual(local({ ...base, lessonMinutes: 180 }), []);
  });
  it('blocks a booking plus its buffer, and the buffer before it', () => {
    const busy = [{ start: '2027-01-10T14:30:00Z', end: '2027-01-10T15:45:00Z' }]; // 16:30-17:30 + 15 min buffer
    assert.deepEqual(local({ ...base, busy }), ['18:30', '18:45', '19:00']);
    const later = [{ start: '2027-01-10T15:15:00Z', end: '2027-01-10T16:00:00Z' }]; // 17:15-18:00
    assert.deepEqual(local({ ...base, busy: later }), ['16:00', '16:15', '18:30', '18:45', '19:00']);
    // With a 15-minute buffer a 16:15 lesson would block until 17:30 > 17:15.
    const withBuffer = { ...base, busy: later, settings: { ...base.settings, buffer_min: 15 } };
    assert.deepEqual(local(withBuffer), ['16:00', '18:30', '18:45', '19:00']);
  });
  it('lets a slot start exactly when a blocked range ends', () => {
    const busy = [{ start: '2027-01-10T14:00:00Z', end: '2027-01-10T15:00:00Z' }]; // 16:00-17:00
    assert.deepEqual(local({ ...base, busy }), ['17:00', '18:30', '18:45', '19:00']);
  });
  it('frees the slot of a cancelled or declined booking', () => {
    const busy = [
      { start: '2027-01-10T14:00:00Z', end: '2027-01-10T16:00:00Z', status: 'cancelled' as const },
      { start: '2027-01-10T16:30:00Z', end: '2027-01-10T17:30:00Z', status: 'declined' as const },
    ];
    assert.deepEqual(local({ ...base, busy }), local(base));
    const active = busy.map((b) => ({ ...b, status: 'confirmed' as const }));
    assert.deepEqual(local({ ...base, busy: active }), []);
  });
  it('returns nothing on a day off', () => {
    assert.deepEqual(local({ ...base, timeOff: [{ first_day: '2027-01-09', last_day: '2027-01-10' }] }), []);
    assert.equal(local({ ...base, timeOff: [{ first_day: '2027-01-11', last_day: '2027-01-12' }] }).length, 8);
  });
  it('stops at the horizon (today counts as day 0)', () => {
    assert.equal(local({ ...base, settings: { ...base.settings, horizon_days: 3 } }).length, 8);
    assert.deepEqual(local({ ...base, settings: { ...base.settings, horizon_days: 2 } }), []);
    assert.deepEqual(local({ ...base, now: new Date('2027-01-11T08:00:00Z') }), []);
  });
  it('enforces the minimum notice', () => {
    // 16:30 local = 14:30Z; 12 hours before is 02:30Z.
    assert.deepEqual(local({ ...base, now: new Date('2027-01-10T02:30:00Z') }), ['16:30', '16:45', '17:00', '18:30', '18:45', '19:00']);
    assert.deepEqual(local({ ...base, now: new Date('2027-01-10T02:31:00Z') }), ['16:45', '17:00', '18:30', '18:45', '19:00']);
  });
  it('uses the right UTC offset on both DST change days', () => {
    const rules = [0, 5].map((weekday) => ({ weekday, start_min: 16 * 60, end_min: 17 * 60 }));
    const march = computeSlots({ ...base, rules, day: '2027-03-26', now: new Date('2027-03-24T00:00:00Z') });
    assert.equal(march[0].toISOString(), '2027-03-26T13:00:00.000Z');
    const october = computeSlots({ ...base, rules, day: '2027-10-31', now: new Date('2027-10-29T00:00:00Z') });
    assert.equal(october[0].toISOString(), '2027-10-31T14:00:00.000Z');
  });
});

describe('busyWindow and slotCovered', () => {
  // 23:30 on 2027-03-24 in Israel (UTC+2) is already 2027-03-24; horizon 2 days.
  const now = new Date('2027-03-24T21:30:00Z');
  const settings = { horizon_days: 2, buffer_min: 15 };
  it('runs from now to the end of the last bookable day plus the buffer', () => {
    const w = busyWindow(now, settings);
    assert.equal(w.from, now.getTime());
    // Last day is 2027-03-25; it ends at 2027-03-26 00:00 Israel = 2027-03-25T22:00Z.
    assert.equal(new Date(w.to).toISOString(), '2027-03-25T22:15:00.000Z');
  });
  it('covers the last slot of the last day, including its buffer', () => {
    const w = busyWindow(now, settings);
    assert.equal(slotCovered(zonedToUtc('2027-03-25', 23 * 60), 60, 15, w), true);
    assert.equal(slotCovered(zonedToUtc('2027-03-25', 23 * 60), 60, 30, w), false);
  });
  it('after midnight a window loaded the day before does not cover the new last day', () => {
    const old = busyWindow(now, settings);
    const later = new Date('2027-03-24T22:05:00Z'); // 00:05 on 2027-03-25
    assert.equal(jerusalemDay(later), '2027-03-25');
    const newLastDaySlot = zonedToUtc('2027-03-26', 9 * 60);
    assert.equal(slotCovered(newLastDaySlot, 60, 15, old), false);
    assert.equal(slotCovered(newLastDaySlot, 60, 15, busyWindow(later, settings)), true);
  });
  it('does not cover slots that start before the window', () => {
    const w = busyWindow(now, settings);
    assert.equal(slotCovered(new Date(now.getTime() - 60_000), 30, 0, w), false);
  });
});

describe('gridHours', () => {
  it('is 08-22 when every lesson fits', () => {
    assert.deepEqual(gridHours([]), { first: 8, last: 22 });
    assert.deepEqual(gridHours([{ startMin: 9 * 60, minutes: 60 }, { startMin: 20 * 60, minutes: 60 }]), { first: 8, last: 22 });
  });
  it('widens for a lesson outside 08-22 or a migrated one before 06:00', () => {
    assert.deepEqual(gridHours([{ startMin: 6 * 60, minutes: 60 }, { startMin: 23 * 60, minutes: 60 }]), {
      first: 6,
      last: 24,
    });
    assert.deepEqual(gridHours([{ startMin: 4 * 60 + 30, minutes: 60 }]), { first: 4, last: 22 });
    assert.deepEqual(gridHours([{ startMin: 23 * 60 + 30, minutes: 60 }]), { first: 8, last: 25 });
  });
});

describe('canStudentCancel', () => {
  const startsAt = '2027-01-10T14:00:00Z';
  it('allows cancelling until the window starts', () => {
    assert.equal(canStudentCancel(startsAt, 24, new Date('2027-01-09T13:59:00Z')), true);
    assert.equal(canStudentCancel(startsAt, 24, new Date('2027-01-09T14:00:00Z')), false);
    assert.equal(canStudentCancel(startsAt, 24, new Date('2027-01-09T14:01:00Z')), false);
  });
  it('with a zero window allows cancelling until the lesson starts', () => {
    assert.equal(canStudentCancel(startsAt, 0, new Date('2027-01-10T13:59:00Z')), true);
    assert.equal(canStudentCancel(startsAt, 0, new Date('2027-01-10T14:00:00Z')), false);
  });
});

describe('canReview', () => {
  const now = new Date('2027-01-10T12:00:00Z');
  const past = '2027-01-10T11:00:00Z';
  const future = '2027-01-10T13:00:00Z';
  it('is true only for a confirmed lesson that has ended and was not reviewed', () => {
    assert.equal(canReview({ status: 'confirmed', ends_at: past }, false, now), true);
    assert.equal(canReview({ status: 'pending', ends_at: past }, false, now), false);
    assert.equal(canReview({ status: 'cancelled', ends_at: past }, false, now), false);
    assert.equal(canReview({ status: 'declined', ends_at: past }, false, now), false);
    assert.equal(canReview({ status: 'confirmed', ends_at: future }, false, now), false);
    assert.equal(canReview({ status: 'confirmed', ends_at: past }, true, now), false);
  });
});

describe('averageRating', () => {
  it('averages to one decimal and is null with no ratings', () => {
    assert.equal(averageRating([]), null);
    assert.equal(averageRating([5]), 5);
    assert.equal(averageRating([5, 4, 4]), 4.3);
    assert.equal(averageRating([1, 2]), 1.5);
  });
});

describe('countLabel', () => {
  it('uses the singular phrase for exactly one', () => {
    assert.equal(countLabel(1, 'ביקורת אחת', '# ביקורות'), 'ביקורת אחת');
    assert.equal(countLabel(2, 'ביקורת אחת', '# ביקורות'), '2 ביקורות');
    assert.equal(countLabel(0, 'נמצא מורה אחד', 'נמצאו # מורים'), 'נמצאו 0 מורים');
    assert.equal(countLabel(11, 'נמצא מורה אחד', 'נמצאו # מורים'), 'נמצאו 11 מורים');
  });
});

describe('tutorShareUrl', () => {
  it('builds a static-hosting link with the base path', () => {
    assert.equal(
      tutorShareUrl('https://comen-il.pages.dev', '', 'abc-123'),
      'https://comen-il.pages.dev/tutor?id=abc-123',
    );
    assert.equal(
      tutorShareUrl('https://comen-il.pages.dev', '', 'id with space'),
      'https://comen-il.pages.dev/tutor?id=id%20with%20space',
    );
  });
});

describe('normalizeIsraeliPhone', () => {
  it('accepts the local form with spaces and dashes, +9725 and 9725', () => {
    for (const input of ['0501234567', '050-1234567', '050 123 4567', ' 05-0123-4567 ', '+972501234567', '+972 50-123-4567', '972501234567', '501234567']) {
      assert.deepEqual(normalizeIsraeliPhone(input), { phone: '+972501234567' }, input);
    }
    assert.deepEqual(normalizeIsraeliPhone('058-9876543'), { phone: '+972589876543' });
  });

  it('rejects landlines, wrong lengths, letters and foreign numbers', () => {
    for (const input of ['', '03-1234567', '02-6543210', '+97231234567', '050123456', '05012345678', '050-12a4567', '+15551234567', '+9720501234567', '0501234567x']) {
      assert.ok('error' in normalizeIsraeliPhone(input), input);
    }
  });
});

describe('accountLabel', () => {
  it('prefers the email, else shows the stored phone in local form, isolated LTR', () => {
    assert.equal(accountLabel({ email: 'a@example.com', phone: '972501234567' }), 'a@example.com');
    assert.equal(accountLabel({ email: '', phone: '972501234567' }), '\u2066050-1234567\u2069');
    assert.equal(accountLabel({ email: null, phone: '+972589876543' }), '\u2066058-9876543\u2069');
    assert.equal(accountLabel({ phone: '15551234567' }), '\u206615551234567\u2069');
    assert.equal(accountLabel({}), '');
  });
});

describe('formatIsraeliPhone and whatsappLink', () => {
  it('formats a stored number for display and for wa.me', () => {
    assert.equal(formatIsraeliPhone('+972501234567'), '050-1234567');
    assert.equal(accountPhoneField('972501234567'), '050-1234567');
    assert.equal(accountPhoneField('+972501234567'), '050-1234567');
    assert.equal(accountPhoneField(''), '');
    assert.equal(accountPhoneField('not-a-phone'), '');
    assert.equal(whatsappLink('+972501234567'), 'https://wa.me/972501234567');
  });
});

describe('normalizeEmail', () => {
  it('trims valid addresses', () => {
    assert.deepEqual(normalizeEmail('  tutor@example.com '), { email: 'tutor@example.com' });
    assert.deepEqual(normalizeEmail('a.b+c@sub.example.co.il'), { email: 'a.b+c@sub.example.co.il' });
  });

  it('rejects malformed and over-long addresses', () => {
    for (const input of ['', 'tutor', 'tutor@', '@example.com', 'tutor@example', 'tu tor@example.com', 'a@b@c.com']) {
      assert.ok('error' in normalizeEmail(input), input);
    }
    assert.ok('error' in normalizeEmail(`${'a'.repeat(243)}@example.com`));
    assert.ok('email' in normalizeEmail(`${'a'.repeat(242)}@example.com`));
  });
});

describe('tutorContactError', () => {
  it('accepts a phone, an email or both', () => {
    assert.equal(tutorContactError({ phone: '050-1234567', email: '' }), null);
    assert.equal(tutorContactError({ phone: '', email: 'tutor@example.com' }), null);
    assert.equal(tutorContactError({ phone: '+972501234567', email: 'tutor@example.com' }), null);
  });

  it('requires a phone or an email; blanks and nulls count as missing', () => {
    for (const contact of [{ phone: '', email: '' }, { phone: '  ', email: ' ' }, { phone: null, email: null }]) {
      assert.equal(tutorContactError(contact), TUTOR_CONTACT_REQUIRED, JSON.stringify(contact));
    }
  });

  it('a WhatsApp number alone does not count', () => {
    assert.equal(tutorContactError({ phone: null, email: null, whatsapp: '+972521234567' }), TUTOR_CONTACT_REQUIRED);
  });
});

describe('isAllowedImageType', () => {
  it('allows JPEG, PNG and WebP only', () => {
    for (const t of ['image/jpeg', 'image/png', 'image/webp']) assert.ok(isAllowedImageType(t), t);
    for (const t of ['image/gif', 'image/svg+xml', 'image/heic', '', 'text/html']) assert.ok(!isAllowedImageType(t), t);
  });
});

describe('coverCrop', () => {
  it('takes the centred square', () => {
    assert.deepEqual(coverCrop(1600, 900), { sx: 350, sy: 0, size: 900 });
    assert.deepEqual(coverCrop(900, 1601), { sx: 0, sy: 350, size: 900 });
    assert.deepEqual(coverCrop(512, 512), { sx: 0, sy: 0, size: 512 });
  });
});

describe('shareProfileLinkHint', () => {
  it('uses neutral copy when approved but hidden from search', () => {
    const hidden = shareProfileLinkHint('approved', true) ?? '';
    assert.match(hidden, /יוצג בחיפוש/);
    assert.doesNotMatch(hidden, /יכולים לקבוע/);
  });
  it('shows no hint for an approved visible profile', () => {
    assert.equal(shareProfileLinkHint('approved', false), undefined);
  });
  it('states the status otherwise', () => {
    assert.match(shareProfileLinkHint('pending', false) ?? '', /יאושר/);
    assert.equal(shareProfileLinkHint('rejected', false), shareProfileLinkHint('pending', true));
    for (const hint of [
      shareProfileLinkHint('approved', true),
      shareProfileLinkHint('pending', false),
      shareProfileLinkHint('rejected', false),
    ]) {
      assert.equal(hint?.includes('/'), false, hint);
    }
  });
});

describe('upcomingReminder', () => {
  const now = new Date('2026-12-12T10:00:00Z');
  const lesson = (id: string, startH: number, status: 'pending' | 'confirmed' | 'cancelled' = 'confirmed') => ({
    id,
    status,
    starts_at: new Date(now.getTime() + startH * 3_600_000).toISOString(),
    ends_at: new Date(now.getTime() + (startH + 1) * 3_600_000).toISOString(),
  });
  it('returns the earliest confirmed lesson within 24h, in any order', () => {
    assert.equal(upcomingReminder([lesson('b', 20), lesson('a', 3), lesson('c', 2, 'pending')], now)?.id, 'a');
  });
  it('includes a lesson in progress and exactly 24h ahead; skips ended, later and inactive ones', () => {
    assert.equal(upcomingReminder([lesson('p', -0.5)], now)?.id, 'p');
    assert.equal(upcomingReminder([lesson('e', 24)], now)?.id, 'e');
    assert.equal(upcomingReminder([lesson('x', -1), lesson('y', 24.25), lesson('z', 1, 'cancelled')], now), null);
  });
});

describe('lessonHistory', () => {
  it('lists ended and declined/cancelled lessons newest first, not upcoming active ones', () => {
    const now = new Date('2026-12-12T10:00:00Z');
    const b = (id: string, start: string, status: 'pending' | 'confirmed' | 'cancelled' | 'declined') => ({
      id,
      status,
      starts_at: start,
      ends_at: new Date(Date.parse(start) + 3_600_000).toISOString(),
    });
    const list = [
      b('old', '2026-12-01T10:00:00Z', 'confirmed'),
      b('future', '2026-12-20T10:00:00Z', 'confirmed'),
      b('cancelledFuture', '2026-12-21T10:00:00Z', 'cancelled'),
      b('running', '2026-12-12T09:30:00Z', 'confirmed'),
      b('ended', '2026-12-12T08:00:00Z', 'pending'),
    ];
    assert.deepEqual(lessonHistory(list, now).map((x) => x.id), ['cancelledFuture', 'ended', 'old']);
  });
});

describe('israel months', () => {
  it('uses the Israel calendar, including the year boundary and February', () => {
    assert.equal(israelMonth(new Date('2026-12-31T21:30:00Z')), '2026-12');
    assert.equal(israelMonth(new Date('2026-12-31T22:30:00Z')), '2027-01');
    assert.equal(shiftMonth('2026-12', 1), '2027-01');
    assert.equal(shiftMonth('2026-01', -1), '2025-12');
    assert.deepEqual(monthBounds('2026-02'), { from: '2026-02-01', to: '2026-02-28' });
    assert.deepEqual(monthBounds('2024-02'), { from: '2024-02-01', to: '2024-02-29' });
    assert.equal(formatMonthTitle('2026-12').includes('דצמבר'), true);
    assert.equal(formatMonthTitle('2026-12').includes('2026'), true);
    assert.equal(formatMonthTitle('2026-12').includes('/'), false);
  });

  it('notes lessons that have not ended, without a slash form', () => {
    assert.equal(openLessonsNote(0), null);
    assert.equal(openLessonsNote(1), 'שיעור אחד עדיין לא נגמר');
    assert.equal(openLessonsNote(3), '3 שיעורים עדיין לא נגמרו');
    assert.equal(openLessonsNote(1)?.includes('/'), false);
    assert.equal(openLessonsNote(3)?.includes('/'), false);
  });
});

describe('tutorMonthStats', () => {
  const now = new Date('2026-12-31T21:30:00Z');
  const prices = new Map<string, number>([
    ['lt', 100],
    ['free', 0],
  ]);

  const booking = (partial: Partial<MonthStatsBooking> & Pick<MonthStatsBooking, 'id' | 'starts_at' | 'status'>): MonthStatsBooking => ({
    ends_at: new Date(Date.parse(partial.starts_at) + 3_600_000).toISOString(),
    student_profile_id: 's1',
    student_name: 'נועה',
    lesson_type_id: 'lt',
    cancel_reason: null,
    paid_via: null,
    ...partial,
  });

  const occurrence = (
    partial: Partial<MonthStatsOccurrence> & Pick<MonthStatsOccurrence, 'seriesId' | 'start'>,
  ): MonthStatsOccurrence => ({
    studentId: 'reg-1',
    studentName: 'דנה',
    day: '2026-12-01',
    end: new Date(Date.parse(partial.start) + 3_600_000).toISOString(),
    cancelled: false,
    lessonTypeId: 'lt',
    ...partial,
  });

  const count = (
    rows: { bookings?: MonthStatsBooking[]; occurrences?: MonthStatsOccurrence[] },
    marks?: { bookingMarks?: [string, 'cash' | 'bit' | 'paybox' | 'no_show'][]; lessonMarks?: [string, 'cash' | 'bit' | 'paybox' | 'no_show'][] },
    month = '2026-12',
  ) =>
    tutorMonthStats(
      {
        bookings: rows.bookings ?? [],
        occurrences: rows.occurrences ?? [],
        bookingMarks: new Map(marks?.bookingMarks ?? []),
        lessonMarks: new Map(marks?.lessonMarks ?? []),
        prices,
      },
      month,
      now,
    );

  it('keeps the Israel month boundary for confirmed lessons and their profiles', () => {
    // 2026-12-31 23:30 in Israel is still December; 22:30Z on Nov 30 is already December there.
    const stats = count({
      bookings: [
        booking({ id: 'dec-early', status: 'confirmed', starts_at: '2026-11-30T22:30:00Z', lesson_type_id: null }),
        booking({ id: 'dec-mid', status: 'confirmed', starts_at: '2026-12-15T10:00:00Z', lesson_type_id: null }),
        booking({ id: 'dec-late', status: 'confirmed', starts_at: '2026-12-31T21:00:00Z', student_profile_id: 's2', lesson_type_id: null }),
        booking({ id: 'cancelled', status: 'cancelled', starts_at: '2026-12-16T10:00:00Z', student_profile_id: 's3', lesson_type_id: null }),
        booking({ id: 'pending', status: 'pending', starts_at: '2026-12-17T10:00:00Z', student_profile_id: 's4', lesson_type_id: null }),
        booking({ id: 'nov', status: 'confirmed', starts_at: '2026-11-30T21:30:00Z', student_profile_id: 's5', lesson_type_id: null }),
        booking({ id: 'jan', status: 'confirmed', starts_at: '2026-12-31T22:00:00Z', student_profile_id: 's6', lesson_type_id: null }),
      ],
    });
    assert.equal(stats.lessons, 3);
    assert.equal(stats.students, 2);
    assert.equal(stats.cancellations, 1);
    assert.equal(stats.openLessons, 1);
    const empty = count({});
    assert.equal(empty.lessons, 0);
    assert.equal(empty.students, 0);
    assert.deepEqual(empty.unmarked, []);
  });

  it('adds regular lessons, paid marks and no-shows, and leaves missing prices out of the sum', () => {
    const stats = count(
      {
        bookings: [
          booking({ id: 'paid', status: 'confirmed', starts_at: '2026-12-01T10:00:00Z', paid_via: 'bit' }),
          booking({ id: 'cash', status: 'confirmed', starts_at: '2026-12-02T10:00:00Z' }),
          booking({ id: 'noshow', status: 'confirmed', starts_at: '2026-12-03T10:00:00Z', student_profile_id: 's2' }),
          booking({ id: 'plain', status: 'confirmed', starts_at: '2026-12-04T10:00:00Z', student_name: 'תלמיד/ה', student_profile_id: null, lesson_type_id: null }),
          booking({ id: 'free', status: 'confirmed', starts_at: '2026-12-05T10:00:00Z', lesson_type_id: 'free' }),
          booking({ id: 'moved', status: 'cancelled', starts_at: '2026-12-06T10:00:00Z', cancel_reason: 'rescheduled' }),
          booking({ id: 'declined', status: 'declined', starts_at: '2026-12-07T10:00:00Z' }),
          booking({ id: 'later', status: 'confirmed', starts_at: '2026-12-31T21:00:00Z' }),
        ],
        occurrences: [
          occurrence({ seriesId: 'ser', start: '2026-12-10T08:00:00Z', day: '2026-12-10' }),
          occurrence({ seriesId: 'ser', start: '2026-12-17T08:00:00Z', day: '2026-12-17', studentId: 'reg-2', studentName: '  ', cancelled: true }),
          occurrence({ seriesId: 'ser', start: '2026-12-24T08:00:00Z', day: '2026-12-24', lessonTypeId: null }),
          occurrence({ seriesId: 'ser', start: '2027-01-02T08:00:00Z', day: '2026-12-31' }),
        ],
      },
      {
        bookingMarks: [
          ['cash', 'cash'],
          ['noshow', 'no_show'],
        ],
        lessonMarks: [['ser|2026-12-24', 'paybox']],
      },
    );

    // paid, cash, plain (no profile), free, later, regular Dec 10, regular Dec 24. Not the no-show, cancellation, reschedule, declined, or January start.
    assert.equal(stats.lessons, 7);
    assert.equal(stats.noShows, 1);
    assert.equal(stats.cancellations, 1);
    // s1 (several), s2 (no-show), reg-1. The unpriced booking has no profile. The cancelled regular is not a student.
    assert.equal(stats.students, 3);
    // paid 100, cash 100, free 0, later 100, regular 100. Plain and the typeless regular stay out. The no-show stays out.
    assert.equal(stats.expectedIls, 400);
    assert.equal(stats.paidIls, 200);
    assert.equal(stats.unpriced, 2);
    assert.equal(stats.openLessons, 1);
    assert.deepEqual(
      stats.unmarked.map((row) => [row.kind, row.studentName, row.priceIls]),
      [
        ['booking', 'ללא שם', null],
        ['booking', 'נועה', 0],
        ['regular', 'דנה', 100],
      ],
    );
    assert.equal(JSON.stringify(stats).includes('/'), false);
  });

  it('counts a moved regular lesson by the day it actually starts', () => {
    const movedAway = count(
      { occurrences: [occurrence({ seriesId: 'ser', start: '2027-01-02T08:00:00Z', day: '2026-12-31' })] },
      { lessonMarks: [['ser|2026-12-31', 'cash']] },
    );
    assert.equal(movedAway.lessons, 0);
    const landed = count(
      { occurrences: [occurrence({ seriesId: 'ser', start: '2027-01-02T08:00:00Z', day: '2026-12-31' })] },
      { lessonMarks: [['ser|2026-12-31', 'cash']] },
      '2027-01',
    );
    assert.equal(landed.lessons, 1);
    assert.equal(landed.paidIls, 100);
    assert.equal(landed.unmarked.length, 0);
  });

  it('prefers a no-show mark over an older paid column', () => {
    const stats = count(
      { bookings: [booking({ id: 'b', status: 'confirmed', starts_at: '2026-12-02T10:00:00Z', paid_via: 'bit' })] },
      { bookingMarks: [['b', 'no_show']] },
    );
    assert.equal(stats.lessons, 0);
    assert.equal(stats.noShows, 1);
    assert.equal(stats.expectedIls, 0);
    assert.equal(stats.paidIls, 0);
  });
});

describe('short tutor links', () => {
  const ids = [
    '00000000-0000-0000-0000-000000000000',
    'ffffffff-ffff-ffff-ffff-ffffffffffff',
    '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
  ];
  it('encodes a UUID as 22 base64url characters and decodes it back', () => {
    for (const id of ids) {
      const short = shortTutorId(id);
      assert.match(short, /^[A-Za-z0-9_-]{22}$/);
      assert.equal(expandTutorId(short), id);
    }
    assert.equal(shortTutorId('00000000-0000-0000-0000-000000000000'), 'A'.repeat(22));
    assert.equal(shortTutorId('3F2504E0-4F89-41D3-9A0C-0305E82C3301'), shortTutorId(ids[2]));
  });
  it('accepts a plain UUID; rejects other lengths, characters and non-zero padding', () => {
    assert.equal(expandTutorId(` ${ids[2].toUpperCase()} `), ids[2]);
    assert.equal(expandTutorId('A'.repeat(21)), null);
    assert.equal(expandTutorId(`${'A'.repeat(21)}=`), null);
    assert.equal(expandTutorId(`${'A'.repeat(21)}B`), null);
    assert.equal(expandTutorId(''), null);
  });
  it('isUuid accepts any-case UUIDs and rejects malformed query ids', () => {
    assert.equal(isUuid(ids[2]), true);
    assert.equal(isUuid(ids[2].toUpperCase()), true);
    assert.equal(isUuid('abc'), false);
    assert.equal(isUuid(`${ids[2]}x`), false);
    assert.equal(isUuid(''), false);
  });
  it('builds the short URL under the base path', () => {
    assert.equal(shortTutorUrl('https://x.netlify.app', '', ids[0]), `https://x.netlify.app/t?id=${'A'.repeat(22)}`);
    assert.equal(
      shortTutorUrl('https://comen-il.pages.dev', '/app', ids[2]),
      `https://comen-il.pages.dev/app/t?id=${shortTutorId(ids[2])}`,
    );
  });
});

describe('hiddenFromSearch', () => {
  it('hides an approved tutor that lacks lesson types or weekly hours', () => {
    assert.equal(hiddenFromSearch('approved', { lessonTypes: true, hours: true }), false);
    assert.equal(hiddenFromSearch('approved', { lessonTypes: true, hours: false }), true);
    assert.equal(hiddenFromSearch('approved', { lessonTypes: false, hours: true }), true);
    assert.equal(hiddenFromSearch('approved', { lessonTypes: false, hours: false }), true);
  });

  it('says nothing for a pending or rejected profile (not listed anyway)', () => {
    for (const status of ['pending', 'rejected'] as const) {
      assert.equal(hiddenFromSearch(status, { lessonTypes: false, hours: false }), false);
    }
  });
});

describe('availabilitySetupTitle', () => {
  it('names what is missing and disappears once both are set', () => {
    assert.equal(availabilitySetupTitle({ lessonTypes: true, hours: true }), null);
    assert.equal(availabilitySetupTitle({ lessonTypes: true, hours: false }), 'עוד לא הגדרת שעות פעילות');
    assert.equal(availabilitySetupTitle({ lessonTypes: false, hours: true }), 'עוד לא הגדרת סוגי שיעורים ומחירים');
    assert.equal(availabilitySetupTitle({ lessonTypes: false, hours: false }), 'עוד לא הגדרת סוגי שיעורים ושעות');
  });
});

describe('pro role wording', () => {
  it('uses the category role and a neutral fallback', () => {
    assert.equal(proDefinite(['מתמטיקה']), 'המורה');
    assert.equal(proDefinite(['יוגה']), 'המאמן');
    assert.equal(proDefinite(['מתמטיקה', 'יוגה']), 'בעל המקצוע');
    assert.equal(proDefinite([]), 'בעל המקצוע');
    assert.equal(bookingRequestSent(['יוגה']), 'ההזמנה נשלחה וממתינה לאישור המאמן.');
    assert.equal(bookingConfirmedLine(['יוגה']), 'האימון נקבע! כל הפרטים בעמוד השיעורים.');
    assert.equal(bookingConfirmedLine(['מתמטיקה']), 'השיעור נקבע! כל הפרטים בעמוד השיעורים.');
    assert.equal(bookingNoteLabel(['יוגה']), 'הודעה למאמן (לא חובה)');
    assert.equal(reschedulePendingCopy(['יוגה']), 'בקשת ההעברה נשלחה וממתינה לאישור המאמן');
    assert.equal(paymentLinkTitle(null), 'לקישור התשלום של בעל המקצוע');
    assert.equal(canApproveTutor({ lessonTypes: true, hours: true }), true);
    assert.equal(canApproveTutor({ lessonTypes: true, hours: false }), false);
    assert.equal(canApproveTutor({ lessonTypes: false, hours: true }), false);
  });
});

describe('tutorReadinessLabels', () => {
  it('covers all four readiness combinations', () => {
    assert.deepEqual(tutorReadinessLabels({ lessonTypes: true, hours: true }), {
      lessonTypes: 'סוגי שיעורים ✓',
      hours: 'שעות פעילות ✓',
      approveHint: null,
    });
    assert.deepEqual(tutorReadinessLabels({ lessonTypes: true, hours: false }), {
      lessonTypes: 'סוגי שיעורים ✓',
      hours: 'חסרות שעות פעילות',
      approveHint: 'לא ניתן לאשר עד שיוספו שעות פעילות',
    });
    assert.deepEqual(tutorReadinessLabels({ lessonTypes: false, hours: true }), {
      lessonTypes: 'חסרים סוגי שיעורים',
      hours: 'שעות פעילות ✓',
      approveHint: 'לא ניתן לאשר עד שיוסף סוג שיעור',
    });
    assert.deepEqual(tutorReadinessLabels({ lessonTypes: false, hours: false }), {
      lessonTypes: 'חסרים סוגי שיעורים',
      hours: 'חסרות שעות פעילות',
      approveHint: 'לא ניתן לאשר עד שיוספו סוג שיעור ושעות פעילות',
    });
  });
});

describe('paidLabel', () => {
  it('shows the payment only on a confirmed booking', () => {
    assert.equal(paidLabel('confirmed', 'bit'), 'שולם ב-Bit');
    assert.equal(paidLabel('confirmed', null), null);
    assert.equal(paidLabel('cancelled', 'bit'), null);
    assert.equal(paidLabel('cancelled', 'paybox'), null);
    assert.equal(paidLabel('declined', 'bit'), null);
    assert.equal(paidLabel('pending', 'bit'), null);
  });
});

describe('lesson marks', () => {
  it('offers cash and a no-show only after the lesson ends, and never a slash form', () => {
    assert.deepEqual(
      lessonMarkChoices(false).map((choice) => choice.label),
      ['לא שולם', 'שולם ב-Bit', 'שולם ב-PayBox'],
    );
    const ended = lessonMarkChoices(true);
    assert.deepEqual(
      ended.map((choice) => choice.value),
      [null, 'cash', 'bit', 'paybox', 'no_show'],
    );
    assert.deepEqual(
      ended.map((choice) => choice.label),
      ['לא סומן', 'שולם במזומן', 'שולם ב-Bit', 'שולם ב-PayBox', 'לא הגיע'],
    );
    for (const choice of [...lessonMarkChoices(false), ...ended]) assert.equal(choice.label.includes('/'), false);
  });

  it('prefers the private mark and falls back to the older payment column', () => {
    assert.equal(shownLessonMark(null, null), null);
    assert.equal(shownLessonMark('bit', null), 'bit');
    assert.equal(shownLessonMark('bit', 'cash'), 'cash');
    assert.equal(shownLessonMark('paybox', 'no_show'), 'no_show');
  });
});

describe('deleteAccountConfirmOk', () => {
  it('matches only the exact word', () => {
    assert.equal(deleteAccountConfirmOk('מחק'), true);
    assert.equal(deleteAccountConfirmOk('מחק '), false);
    assert.equal(deleteAccountConfirmOk('מחיקה'), false);
    assert.equal(deleteAccountConfirmOk(''), false);
  });
});

describe('bookingStudentLabel', () => {
  it('keeps real names and falls back for anonymized rows', () => {
    assert.equal(bookingStudentLabel('נועה'), 'נועה');
    assert.equal(bookingStudentLabel(''), 'ללא שם');
    assert.equal(bookingStudentLabel('תלמיד/ה'), 'ללא שם');
  });
  it('bookingStudentName is empty for unnamed rows, for use inside sentences', () => {
    assert.equal(bookingStudentName(' נועה '), 'נועה');
    assert.equal(bookingStudentName(''), '');
    assert.equal(bookingStudentName('תלמיד/ה'), '');
    assert.equal(bookingStudentName('ללא שם'), '');
  });
});

describe('showDeletedTutorLabel', () => {
  it('is true only when tutor_id is null', () => {
    assert.equal(showDeletedTutorLabel(null), true);
    assert.equal(showDeletedTutorLabel('00000000-0000-4000-8000-000000000001'), false);
  });
});

describe('hasActiveFilters', () => {
  it('is false for an empty query and empty picks', () => {
    assert.equal(hasActiveFilters({}), false);
    assert.equal(hasActiveFilters({ subjects: [], levels: [] }), false);
  });
  it('is true for any single filter', () => {
    const singles = [
      { domain: 'music' as const },
      { locality: 8600 },
      { levels: ['תיכון'] },
      { subjects: ['מתמטיקה'] },
      { mode: 'online' as const },
      { maxPrice: 150 },
      { day: '2026-12-14' },
    ];
    for (const q of singles) assert.equal(hasActiveFilters(q), true, JSON.stringify(q));
  });
});

describe('bayesRating', () => {
  it('pulls tutors with few reviews toward 4.0', () => {
    assert.equal(bayesRating(undefined), 4);
    assert.equal(bayesRating({ review_count: 0, rating_avg: null }), 4);
    assert.equal(bayesRating({ review_count: 1, rating_avg: 5 }), (3 * 4 + 5) / 4);
    assert.equal(bayesRating({ review_count: 10, rating_avg: 4.5 }), (3 * 4 + 45) / 13);
  });
});

describe('recommendScore', () => {
  it('rewards ratings, volume and a slot within a week', () => {
    const now = new Date('2026-06-01T12:00:00+03:00');
    const base: TutorStats = {
      tutor_id: 'a',
      review_count: 10,
      rating_avg: 5,
      completed_lessons: 50,
      students: 20,
      next_free_at: new Date(now.getTime() + 2 * 86_400_000).toISOString(),
    };
    const bare: TutorStats = { ...base, completed_lessons: 0, next_free_at: null };
    assert.ok(recommendScore(base, now) > recommendScore(bare, now));
  });
});

describe('sortTutors', () => {
  const now = new Date('2026-06-01T12:00:00+03:00');
  const t = (id: string, price: number | null) => ({ id, price_ils: price });
  const stats = (id: string, partial: Partial<TutorStats>): TutorStats => ({
    tutor_id: id,
    review_count: 0,
    rating_avg: null,
    completed_lessons: 0,
    students: 0,
    next_free_at: null,
    ...partial,
  });
  const map = (...rows: TutorStats[]) => new Map(rows.map((r) => [r.tutor_id, r]));

  it('sorts by price with nulls last', () => {
    const tutors = [t('a', 200), t('b', null), t('c', 100)];
    assert.deepEqual(
      sortTutors(tutors, 'price_asc', map(), now).map((x) => x.id),
      ['c', 'a', 'b'],
    );
    assert.deepEqual(
      sortTutors(tutors, 'price_desc', map(), now).map((x) => x.id),
      ['a', 'c', 'b'],
    );
  });

  it('puts rated tutors first for דירוג', () => {
    const tutors = [t('few', 1), t('many', 1)];
    const s = map(
      stats('few', { review_count: 2, rating_avg: 5 }),
      stats('many', { review_count: 4, rating_avg: 4 }),
    );
    assert.deepEqual(sortTutors(tutors, 'rating', s, now).map((x) => x.id), ['many', 'few']);
  });

  it('sorts recommended by score descending', () => {
    const tutors = [t('low', 1), t('mid', 1), t('high', 1)];
    const soon = new Date(now.getTime() + 2 * 86_400_000).toISOString();
    const s = map(
      stats('low', { review_count: 0, rating_avg: null, completed_lessons: 0 }),
      stats('mid', { review_count: 5, rating_avg: 4.5, completed_lessons: 10 }),
      stats('high', {
        review_count: 10,
        rating_avg: 5,
        completed_lessons: 50,
        students: 8,
        next_free_at: soon,
      }),
    );
    assert.deepEqual(sortTutors(tutors, 'recommended', s, now).map((x) => x.id), ['high', 'mid', 'low']);
  });

  it('keeps server order on recommended ties', () => {
    const tutors = [t('first', 1), t('second', 1), t('third', 1)];
    const s = map(stats('first', {}), stats('second', {}), stats('third', {}));
    assert.deepEqual(sortTutors(tutors, 'recommended', s, now).map((x) => x.id), ['first', 'second', 'third']);
  });

  it('falls back to recommended without locality for הכי קרוב', () => {
    const tutors = [t('low', 1), t('high', 1)];
    const s = map(
      stats('low', { review_count: 1, rating_avg: 3, completed_lessons: 0 }),
      stats('high', { review_count: 1, rating_avg: 5, completed_lessons: 0 }),
    );
    assert.deepEqual(sortTutors(tutors, 'nearest', s, now).map((x) => x.id), ['high', 'low']);
  });

  it('sorts by distance when locality is set', () => {
    const tutors = [t('far', 1), t('near', 1), t('unknown', 1)];
    const order = sortTutors(tutors, 'nearest', map(), now, (row) =>
      row.id === 'near' ? 2 : row.id === 'far' ? 20 : null,
    ).map((x) => x.id);
    assert.deepEqual(order, ['near', 'far', 'unknown']);
  });

  it('sorts popular and earliest slots', () => {
    const tutors = [t('a', 1), t('b', 1)];
    const popular = map(stats('a', { students: 1 }), stats('b', { students: 3, completed_lessons: 10 }));
    assert.deepEqual(sortTutors(tutors, 'popular', popular, now).map((x) => x.id), ['b', 'a']);
    const soon = new Date(now.getTime() + 86_400_000).toISOString();
    const late = new Date(now.getTime() + 5 * 86_400_000).toISOString();
    const earliest = map(stats('a', { next_free_at: late }), stats('b', { next_free_at: soon }));
    assert.deepEqual(sortTutors(tutors, 'earliest', earliest, now).map((x) => x.id), ['b', 'a']);
  });
});

describe('reviewerName', () => {
  it('uses the first word, else אנונימי', () => {
    assert.equal(reviewerName('נועה כהן'), 'נועה');
    assert.equal(reviewerName('  '), 'אנונימי');
    assert.equal(reviewerName(null), 'אנונימי');
    assert.equal(reviewerName('תלמיד/ה'), 'אנונימי');
    assert.equal(reviewerName(' ללא שם '), 'אנונימי');
  });
});

describe('reviewTargets', () => {
  const now = new Date('2026-06-15T12:00:00+03:00');
  const past = '2026-06-01T10:00:00.000Z';
  const future = '2026-06-20T10:00:00.000Z';

  it('skips siblings, cancelled or future lessons and marks edits', () => {
    const bookings = [
      {
        id: 'b1',
        status: 'confirmed' as const,
        ends_at: past,
        tutor_id: 't1',
        student_profile_id: 'p1',
      },
      {
        id: 'b2',
        status: 'confirmed' as const,
        ends_at: past,
        tutor_id: 't1',
        student_profile_id: 'p2',
      },
      { id: 'b3', status: 'cancelled' as const, ends_at: past, tutor_id: 't2', student_profile_id: 'p1' },
      { id: 'b4', status: 'confirmed' as const, ends_at: future, tutor_id: 't3', student_profile_id: 'p1' },
    ];
    const myReviews = [
      { id: 'r1', student_profile_id: 'p1', tutor_id: 't1', rating: 4, body: 'טוב' },
    ];
    const targets = reviewTargets(bookings, myReviews, now);
    assert.equal(targets.size, 2);
    assert.deepEqual(targets.get('b1'), {
      studentProfileId: 'p1',
      tutorId: 't1',
      existing: myReviews[0],
    });
    assert.deepEqual(targets.get('b2'), { studentProfileId: 'p2', tutorId: 't1', existing: null });
  });
});

describe('level renames (migration 0055)', () => {
  it('maps by position in one pass, never twice', () => {
    assert.deepEqual(renameLegacyLevels(['מתחילים', 'ממשיכים', 'מתקדמים']), ['מתחילים', 'מתקדמים', 'מקצוענים']);
    assert.deepEqual(renameLegacyLevels(['ממשיכים']), ['מתקדמים']);
    assert.deepEqual(renameLegacyLevels(['מתקדמים', 'בגרויות']), ['מקצוענים', 'בגרויות']);
    assert.deepEqual(renameLegacyLevels(['ממשיכים', 'גיל הזהב', 'אחרי לידה']), ['מתקדמים', 'גיל הזהב', 'אחרי לידה']);
    assert.deepEqual(renameLegacyLevels(['יסודי', 'מתחילים']), ['יסודי', 'מתחילים']);
    assert.deepEqual(renameLegacyLevels([]), []);
  });

  it('turns every old music and fitness option into a current one', () => {
    const oldMusic = ['מתחילים', 'ממשיכים', 'מתקדמים'];
    const oldFitness = ['מתחילים', 'ממשיכים', 'גיל הזהב', 'אחרי לידה'];
    assert.deepEqual(renameLegacyLevels(oldMusic), [...MUSIC_LEVELS]);
    for (const l of renameLegacyLevels(oldFitness)) assert.ok((FITNESS_LEVELS as readonly string[]).includes(l), l);
  });

  it('matches the CASE in the migration and the new checks', () => {
    const sql = readFileSync('supabase/migrations/0055_level_renames.sql', 'utf8');
    const cases = [...sql.matchAll(/case l((?: when '[^']+' then '[^']+')+) else l end/g)];
    assert.equal(cases.length, 2, 'tutors and tutor_alerts');
    for (const [, whens] of cases) {
      const pairs = Object.fromEntries([...whens.matchAll(/when '([^']+)' then '([^']+)'/g)].map((m) => [m[1], m[2]]));
      assert.deepEqual(pairs, LEGACY_LEVEL_RENAMES);
    }
    const allLevels = [...new Set([...LEVELS.filter((l) => l !== 'תיכון'), ...MUSIC_LEVELS, ...FITNESS_LEVELS])];
    for (const constraint of ['tutors_levels_check', 'tutor_alerts_levels_check']) {
      const addAt = sql.indexOf(`add constraint ${constraint}`);
      assert.ok(addAt >= 0, constraint);
      const arrayAt = sql.indexOf('array[', addAt);
      const found = [...sql.slice(arrayAt, sql.indexOf(']', arrayAt)).matchAll(/'([^']*)'/g)].map((m) => m[1]);
      assert.deepEqual(found, allLevels, constraint);
    }
    assert.equal(/create policy|grant |enable row level security/i.test(sql), false);
  });
});

describe('student search and profile copy', () => {
  it('puts the filtered subject first and keeps the rest in stored order', () => {
    const tutor = { subjects: ['מדעי המחשב', 'מתמטיקה', 'פיזיקה'], bagrut_units: [] };
    assert.equal(tutorSubjectsDisplayLine(tutor), 'מדעי המחשב · מתמטיקה · פיזיקה');
    assert.equal(tutorSubjectsDisplayLine(tutor, ['מתמטיקה']), 'מתמטיקה · מדעי המחשב · פיזיקה');
    assert.deepEqual(preferSubjects(['א', 'ב'], []), ['א', 'ב']);
    assert.deepEqual(preferSubjects(['א', 'ב'], ['אין']), ['א', 'ב']);
  });

  it('keeps a hyphenated city in written order', () => {
    const shown = bidiPlaceName('תל אביב - יפו');
    assert.ok(shown.startsWith('\u2067'));
    assert.ok(shown.endsWith('\u2069'));
    assert.ok(shown.includes('תל אביב'));
    assert.ok(shown.indexOf('תל אביב') < shown.indexOf('יפו'));
    assert.equal(shown.includes(' - '), false);
    assert.equal(bidiPlaceName('רמת גן'), 'רמת גן');
  });

  it('drops unfilled about lines and keeps the rest', () => {
    const bio = 'מאמן כושר.\nמאמנים כבר ___ שנים\nהכשרה ותעודות: ___\n\nאימונים אישיים.';
    assert.equal(publicBio(bio), 'מאמן כושר.\nאימונים אישיים.');
    assert.equal(publicBio('רק שורות ריקות\n___'), 'רק שורות ריקות');
    assert.equal(publicBio(null), '');
  });

  it('distinguishes two services that share a name', () => {
    const types = [
      { name: 'אימון אישי', minutes: 60, price_ils: 180 },
      { name: 'אימון אישי', minutes: 45, price_ils: 100 },
      { name: 'שיחת היכרות', minutes: 30, price_ils: 0 },
    ];
    assert.equal(serviceDisplayName(types[0], types), 'אימון אישי · 60 דק׳');
    assert.equal(serviceDisplayName(types[1], types), 'אימון אישי · 45 דק׳');
    assert.equal(serviceDisplayName(types[2], types), 'שיחת היכרות');
    const same = [
      { name: 'אימון אישי', minutes: 60, price_ils: 180 },
      { name: 'אימון אישי', minutes: 60, price_ils: 100 },
    ];
    assert.equal(serviceDisplayName(same[0], same), 'אימון אישי · ₪180');
    assert.equal(serviceDisplayName(same[1], same), 'אימון אישי · ₪100');
  });

  it('keeps the starting price on one line and stays profession-neutral', () => {
    assert.equal(fromPriceLabel(100), 'החל מ-\u2066₪100\u2069');
    assert.equal(bookingApprovalLine(false), 'כל הזמנה נשלחת לבעל המקצוע לאישור.');
    assert.equal(bookingApprovalLine(true), 'השיעור נקבע מיד עם ההזמנה.');
  });

  it('shows the entered name and ignores the placeholder', () => {
    const me = (name: string, linked: string | null = null) => ({ name, student_profile_id: linked });
    assert.equal(accountDisplayName({ me: me('נועה'), profiles: [{ id: 'a', name: 'נועה' }] }), 'נועה');
    assert.equal(accountDisplayName({ me: me('תלמיד/ה'), profiles: [{ id: 'a', name: 'דנה' }] }), 'דנה');
    assert.equal(
      accountDisplayName({ me: me('תלמיד/ה'), profiles: [{ id: 'a', name: 'תלמיד/ה' }, { id: 'b', name: 'דנה' }] }),
      null,
    );
    assert.equal(
      accountDisplayName({ me: me('', 'b'), profiles: [{ id: 'a', name: 'רון' }, { id: 'b', name: 'דנה' }] }),
      'דנה',
    );
    assert.equal(accountDisplayName(null), null);
  });

  it('picks the login own student profile', () => {
    const profiles = [{ id: 'a' }, { id: 'b' }];
    assert.equal(ownStudentProfileId({ me: { student_profile_id: null }, profiles }), 'a');
    assert.equal(ownStudentProfileId({ me: { student_profile_id: 'b' }, profiles }), 'b');
    assert.equal(ownStudentProfileId({ me: { student_profile_id: 'gone' }, profiles }), 'a');
    assert.equal(ownStudentProfileId({ me: null, profiles }), 'a');
    assert.equal(ownStudentProfileId({ me: null, profiles: [] }), null);
  });

  it('adds תיכון to the level checks without touching policies', () => {
    const sql = readFileSync('supabase/migrations/0080_high_school_level.sql', 'utf8');
    const allLevels = [...new Set([...LEVELS, ...MUSIC_LEVELS, ...FITNESS_LEVELS])];
    for (const constraint of ['tutors_levels_check', 'tutor_alerts_levels_check']) {
      const addAt = sql.indexOf(`add constraint ${constraint}`);
      assert.ok(addAt >= 0, constraint);
      const arrayAt = sql.indexOf('array[', addAt);
      const found = [...sql.slice(arrayAt, sql.indexOf(']', arrayAt)).matchAll(/'([^']*)'/g)].map((m) => m[1]);
      assert.deepEqual(found, allLevels, constraint);
    }
    assert.equal(/create policy|grant |enable row level security|delete from/i.test(sql), false);
  });
});
