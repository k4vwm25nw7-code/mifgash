/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  activeFilterCount,
  bookingShareLine,
  CATEGORY_TEMPLATES,
  DAY_END_MIN,
  DAY_START_MIN,
  DOMAIN_KEYS,
  DOMAINS,
  domainTerms,
  FITNESS_LEVELS,
  FITNESS_SUBJECT_GROUPS,
  FITNESS_SUBJECTS,
  hasActiveFilters,
  keepFilter,
  LESSON_MINUTES,
  LEVELS,
  levelsOf,
  MUSIC_LEVELS,
  MUSIC_SUBJECTS,
  parseDomain,
  pgArrayLiteral,
  presetRules,
  rulesOverlap,
  shareMessage,
  SLOT_STEP_MIN,
  SUBJECTS,
  subjectLevelError,
  subjectsOf,
  tutorDomains,
  tutorQueryFilters,
  tutorTerms,
  whatsappShareLink,
} from '../../src/lib/domain.ts';
import { alertSummary, browseQueryToAlertPayload } from '../../src/lib/tutorAlerts.ts';

describe('fitness vocabulary', () => {
  it('lists the fitness subjects in groups and maps them to the fitness domain', () => {
    assert.deepEqual(
      FITNESS_SUBJECT_GROUPS.map((g) => [g.label, ...g.subjects]),
      [
        ['כושר', 'אימון כוח', 'אימון פונקציונלי', 'ירידה במשקל', 'קליסטניקס', 'קרוספיט', 'שיקום אחרי פציעה'],
        ['גוף ונפש', 'יוגה', 'פילאטיס מזרן', 'פילאטיס מכשירים'],
        ['סיבולת', 'ריצה', 'שחייה', 'אופניים', 'טריאתלון'],
        ['מחבט וכדור', 'טניס', 'פאדל', 'פיקלבול', 'כדורסל', 'כדורגל'],
        ['טיפוס ואקסטרים', 'טיפוס/בולדרינג', 'גלישת גלים', 'סקייטבורד'],
        ['לחימה', 'אגרוף', 'קיקבוקס', 'קרב מגע', "ג'יו-ג'יטסו ברזילאי"],
      ],
    );
    assert.deepEqual(FITNESS_SUBJECTS, FITNESS_SUBJECT_GROUPS.flatMap((g) => g.subjects));
    assert.equal(new Set(FITNESS_SUBJECTS).size, FITNESS_SUBJECTS.length);
    assert.equal(FITNESS_SUBJECTS.includes('פילאטיס'), false);
    assert.equal(DOMAINS.fitness, 'ספורט');
    assert.deepEqual(FITNESS_LEVELS, ['מתחילים', 'מתקדמים', 'מקצוענים', 'גיל הזהב', 'אחרי לידה']);
    assert.deepEqual(DOMAIN_KEYS, ['academic', 'music', 'fitness']);
    assert.equal(subjectsOf('fitness'), FITNESS_SUBJECTS);
    assert.equal(levelsOf('fitness'), FITNESS_LEVELS);
    assert.deepEqual(tutorDomains(['יוגה', 'גיטרה', 'מתמטיקה']), ['academic', 'music', 'fitness']);
    assert.deepEqual(tutorDomains(['פילאטיס מזרן']), ['fitness']);
    assert.equal(CATEGORY_TEMPLATES.fitness.hint, 'אימונים אישיים');
  });

  it('parses ?c= values and ignores anything else', () => {
    assert.equal(parseDomain('fitness'), 'fitness');
    assert.equal(parseDomain(['music', 'fitness']), 'music');
    assert.equal(parseDomain('Fitness'), undefined);
    assert.equal(parseDomain('care'), undefined);
    assert.equal(parseDomain('toString'), undefined);
    assert.equal(parseDomain(undefined), undefined);
  });
});

describe('subjectLevelError with three domains', () => {
  it('accepts a fitness pro with fitness levels, including the levels shared with music', () => {
    assert.equal(subjectLevelError(['פילאטיס מזרן'], ['גיל הזהב']), null);
    assert.equal(subjectLevelError(['קרוספיט'], ['מתחילים']), null);
    assert.equal(subjectLevelError(['פילאטיס'], ['מתחילים']), 'יש מקצוע שאינו ברשימה');
    assert.equal(subjectLevelError(['יוגה'], ['מתחילים']), null);
    assert.equal(subjectLevelError(['גיטרה'], ['מתחילים']), null);
    assert.equal(subjectLevelError(['גיטרה', 'ריצה'], ['מתקדמים', 'מקצוענים']), null);
    assert.equal(subjectLevelError(['ריצה'], ['ממשיכים']), 'יש שלב שאינו ברשימה');
  });

  it('asks for a level of each chosen domain and refuses levels without their domain', () => {
    assert.equal(subjectLevelError(['ריצה'], []), 'יש לבחור לפחות קהל יעד אחד לאימונים');
    assert.equal(subjectLevelError(['ריצה'], ['בגרויות']), 'יש לבחור לפחות קהל יעד אחד לאימונים');
    assert.equal(subjectLevelError(['ריצה', 'גיטרה'], ['גיל הזהב']), 'יש לבחור לפחות רמת נגינה אחת');
    assert.equal(subjectLevelError(['גיטרה'], ['מתחילים', 'אחרי לידה']), 'נבחר קהל יעד בלי תחום אימון');
    assert.equal(subjectLevelError(['מתמטיקה'], ['יסודי', 'מתקדמים']), 'נבחרה רמת נגינה בלי כלי נגינה');
    assert.equal(subjectLevelError(['פולו'], ['מתחילים']), 'יש מקצוע שאינו ברשימה');
    assert.equal(subjectLevelError(['ריצה'], ['מומחים']), 'יש שלב שאינו ברשימה');
  });
});

describe('category templates', () => {
  it('has bookable service drafts and grid-aligned, non-overlapping hour presets for every domain', () => {
    for (const d of DOMAIN_KEYS) {
      const t = CATEGORY_TEMPLATES[d];
      assert.ok(t.services.length > 0, d);
      for (const s of t.services) {
        assert.ok((LESSON_MINUTES as readonly number[]).includes(s.minutes), `${d} ${s.name}`);
        assert.ok(Number.isInteger(s.price_ils) && s.price_ils > 0 && s.price_ils <= 100000, `${d} ${s.name}`);
        assert.ok(s.name.length > 0 && s.name.length <= 60);
      }
      assert.ok(t.hours.length > 0, d);
      for (const p of t.hours) {
        for (const r of p.rules) {
          assert.ok(r.weekday >= 0 && r.weekday <= 6);
          assert.ok(r.start_min >= DAY_START_MIN && r.end_min <= DAY_END_MIN && r.start_min < r.end_min, p.key);
          assert.equal(r.start_min % SLOT_STEP_MIN, 0);
          assert.equal(r.end_min % SLOT_STEP_MIN, 0);
        }
      }
      const all = presetRules(t.hours.map((h) => h.key), t.hours);
      assert.equal(rulesOverlap(all), false, d);
      assert.equal('bio' in t, false);
    }
  });

  it('drafts the fitness services and hours from the proposal', () => {
    const f = CATEGORY_TEMPLATES.fitness;
    assert.deepEqual(
      f.services.map((s) => [s.name, s.minutes]),
      [
        ['אימון אישי', 60],
        ['אימון זוגי', 60],
        ['שיחת היכרות', 30],
      ],
    );
    assert.deepEqual(
      f.hours.map((h) => h.label),
      [
        'בקרים א׳–ה׳ \u206606:00–10:00\u2069',
        'ערבים א׳–ה׳ \u206617:00–21:00\u2069',
        'סופ״ש ו׳ \u206608:00–14:00\u2069, ש׳ \u206619:00–22:00\u2069',
      ],
    );
    const mornings = presetRules(['mornings'], f.hours);
    assert.deepEqual(
      mornings.map((r) => r.weekday),
      [0, 1, 2, 3, 4],
    );
    assert.deepEqual(mornings[0], { weekday: 0, start_min: 360, end_min: 600 });
    assert.deepEqual(presetRules([], f.hours), []);
    // The weekend: Friday morning to early afternoon, Saturday evening only.
    assert.deepEqual(presetRules(['weekend'], f.hours), [
      { weekday: 5, start_min: 480, end_min: 840 },
      { weekday: 6, start_min: 1140, end_min: 1320 },
    ]);
    assert.equal(presetRules(['mornings', 'evenings', 'weekend'], f.hours).length, 12);
  });

  it('detects overlapping weekly ranges and dedupes identical ones', () => {
    assert.equal(rulesOverlap([{ weekday: 1, start_min: 600, end_min: 720 }, { weekday: 1, start_min: 700, end_min: 800 }]), true);
    assert.equal(rulesOverlap([{ weekday: 1, start_min: 600, end_min: 720 }, { weekday: 1, start_min: 720, end_min: 800 }]), false);
    assert.equal(rulesOverlap([{ weekday: 1, start_min: 600, end_min: 720 }, { weekday: 2, start_min: 600, end_min: 720 }]), false);
    const twice = CATEGORY_TEMPLATES.fitness.hours.map((h) => ({ ...h, key: 'x' }));
    assert.equal(presetRules(['x'], [...twice, ...twice]).length, 12);
  });

  it('words a fitness-only pro as מאמן and everyone else as מורה', () => {
    assert.equal(domainTerms('fitness').session, 'אימון');
    assert.equal(domainTerms(undefined).pro, 'מורה');
    assert.equal(tutorTerms(['יוגה', 'ריצה']).pros, 'מאמנים');
    assert.equal(tutorTerms(['יוגה', 'גיטרה']).pro, 'מורה');
    assert.equal(tutorTerms([]).session, 'שיעור');
    assert.equal(whatsappShareLink('שלום & a=b'), 'https://wa.me/?text=%D7%A9%D7%9C%D7%95%D7%9D%20%26%20a%3Db');
    assert.equal(
      shareMessage('fitness', 'https://x.test/t?id=a'),
      'שלום! אפשר לראות את הפרופיל שלי ולקבוע אימון ב־Leenk: https://x.test/t?id=a',
    );
    assert.equal(bookingShareLine(), 'שלום! אפשר לראות את הדף שלי ולקבוע מפגש');
    assert.equal(bookingShareLine().includes('/'), false);
  });
});

describe('where and week filters', () => {
  it('maps at_home to the at_home column, with the locality in the coverage', () => {
    assert.deepEqual(tutorQueryFilters({ mode: 'at_home' }), [{ column: 'at_home', operator: 'eq', value: 'true' }]);
    assert.deepEqual(tutorQueryFilters({ mode: 'at_home', locality: 5000 }), [
      { column: 'at_home', operator: 'eq', value: 'true' },
      { column: 'coverage_locality_ids', operator: 'cs', value: '{5000}' },
    ]);
  });

  it('filters the fitness domain by its subjects', () => {
    assert.deepEqual(tutorQueryFilters({ domain: 'fitness' }), [
      { column: 'subjects', operator: 'ov', value: pgArrayLiteral(FITNESS_SUBJECTS) },
    ]);
  });

  it('quotes sports names that contain a slash or an apostrophe, and ANDs shared levels', () => {
    const awkward = ['טיפוס/בולדרינג', "ג'יו-ג'יטסו ברזילאי"];
    assert.equal(pgArrayLiteral(awkward), '{"טיפוס/בולדרינג","ג\'יו-ג\'יטסו ברזילאי"}');
    assert.deepEqual(
      tutorQueryFilters({
        domain: 'fitness',
        subjects: awkward,
        levels: ['מתחילים', 'מקצוענים', 'אחרי לידה'],
        mode: 'at_home',
        locality: 5000,
        week: true,
      }),
      [
        { column: 'subjects', operator: 'ov', value: pgArrayLiteral(FITNESS_SUBJECTS) },
        { column: 'levels', operator: 'ov', value: pgArrayLiteral(['מתחילים', 'מקצוענים', 'אחרי לידה']) },
        { column: 'subjects', operator: 'ov', value: pgArrayLiteral(awkward) },
        { column: 'at_home', operator: 'eq', value: 'true' },
        { column: 'coverage_locality_ids', operator: 'cs', value: '{5000}' },
      ],
    );
    // Week is an id list from tutors_available_week, not a tutors column.
    assert.equal(
      tutorQueryFilters({ domain: 'fitness', week: true }).some((f) => 'column' in f && f.column === 'week'),
      false,
    );
  });

  it('keeps levels shared with music when the category changes, and drops the rest', () => {
    assert.deepEqual(keepFilter(['מתחילים', 'בגרויות', 'אחרי לידה'], FITNESS_LEVELS), ['מתחילים', 'אחרי לידה']);
    assert.deepEqual(keepFilter(['מתחילים', 'אחרי לידה', 'מקצוענים'], MUSIC_LEVELS), ['מתחילים', 'מקצוענים']);
    assert.deepEqual(keepFilter(['טיפוס/בולדרינג', "ג'יו-ג'יטסו ברזילאי", 'מתמטיקה'], FITNESS_SUBJECTS), [
      'טיפוס/בולדרינג',
      "ג'יו-ג'יטסו ברזילאי",
    ]);
    assert.equal(keepFilter(['בגרויות'], FITNESS_LEVELS), undefined);
  });

  it('counts the week chip and keeps it out of saved alerts', () => {
    assert.equal(hasActiveFilters({ week: true }), true);
    assert.equal(hasActiveFilters({ week: false }), false);
    assert.equal(activeFilterCount({ week: true, mode: 'at_home', domain: 'fitness' }), 3);
    assert.deepEqual(browseQueryToAlertPayload({ week: true, domain: 'fitness', mode: 'at_home' }), {
      domain: 'fitness',
      mode: 'at_home',
    });
    assert.equal(alertSummary({ id: 'a', domain: 'fitness', mode: 'at_home' }), 'ספורט · בבית בעל המקצוע');
  });
});

describe('migration 0053', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0053_fitness_category.sql', import.meta.url), 'utf8');

  function literals(constraint: string): string[] {
    const at = sql.indexOf(`constraint ${constraint}`, sql.indexOf('add constraint'));
    const addAt = sql.indexOf(`add constraint ${constraint}`);
    assert.ok(at >= 0 && addAt >= 0, constraint);
    const arrayAt = sql.indexOf('array[', addAt);
    const end = sql.indexOf(']', arrayAt);
    return [...sql.slice(arrayAt, end).matchAll(/'([^']*)'/g)].map((m) => m[1]);
  }

  // The levels as 0053 left them (0055 renamed ממשיכים and מתקדמים).
  const allLevels = [...LEVELS.filter((l) => l !== 'תיכון'), 'מתחילים', 'ממשיכים', 'מתקדמים', 'גיל הזהב', 'אחרי לידה'];
  const fitness0053 = ['אימון כוח', 'אימון פונקציונלי', 'ירידה במשקל', 'ריצה', 'פילאטיס', 'יוגה', 'שיקום אחרי פציעה'];
  const allSubjects = [...SUBJECTS, ...MUSIC_SUBJECTS, ...fitness0053];

  it('checks the same subjects and levels as domain.ts on tutors and alerts', () => {
    assert.deepEqual(literals('tutors_subjects_check'), allSubjects);
    assert.deepEqual(literals('tutors_levels_check'), allLevels);
    assert.deepEqual(literals('tutor_alerts_subjects_check'), allSubjects);
    assert.deepEqual(literals('tutor_alerts_levels_check'), allLevels);
    assert.match(sql, /check \(domain in \('academic', 'music', 'fitness'\)\)/);
    assert.match(sql, /check \(mode in \('online', 'in_person', 'at_home'\)\)/);
    assert.match(sql, /fitness_subjects text\[\] := array\[\s*'אימון כוח', 'אימון פונקציונלי', 'ירידה במשקל', 'ריצה', 'פילאטיס', 'יוגה', 'שיקום אחרי פציעה'\s*\]/);
  });

  it('adds no policy, keeps tutor_alert_matches private and opens only the week RPC', () => {
    assert.equal(/create policy|enable row level security|grant (select|insert|update|delete)/i.test(sql), false);
    assert.match(sql, /revoke all on function public\.tutor_alert_matches\(uuid, uuid\) from public, anon, authenticated;/);
    assert.match(sql, /revoke all on function public\.tutors_available_week\(\) from public;/);
    assert.match(sql, /grant execute on function public\.tutors_available_week\(\) to anon, authenticated;/);
    assert.equal((sql.match(/grant /g) ?? []).length, 1);
  });
});

describe('migration 0054', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0054_fitness_sports_subjects.sql', import.meta.url), 'utf8');

  function sqlLiterals(chunk: string): string[] {
    return [...chunk.matchAll(/'(?:[^']|'')*'/g)].map((m) => m[0].slice(1, -1).replace(/''/g, "'"));
  }

  function constraintLiterals(name: string): string[] {
    const addAt = sql.indexOf(`add constraint ${name}`);
    assert.ok(addAt >= 0, name);
    const arrayAt = sql.indexOf('array[', addAt);
    const end = sql.indexOf(']::text[]', arrayAt);
    assert.ok(arrayAt >= 0 && end > arrayAt, name);
    return sqlLiterals(sql.slice(arrayAt, end));
  }

  const allSubjects = [...SUBJECTS, ...MUSIC_SUBJECTS, ...FITNESS_SUBJECTS];

  it('renames pilates before the new check, and the checks match domain.ts', () => {
    const drop = sql.indexOf('drop constraint if exists tutors_subjects_check');
    const rename = sql.indexOf("array_replace(subjects, 'פילאטיס', 'פילאטיס מזרן')");
    const add = sql.indexOf('add constraint tutors_subjects_check');
    assert.ok(drop >= 0 && drop < rename && rename < add);
    const alertDrop = sql.indexOf('drop constraint if exists tutor_alerts_subjects_check');
    const alertAdd = sql.indexOf('add constraint tutor_alerts_subjects_check');
    assert.ok(alertDrop > rename && alertDrop < alertAdd);
    assert.deepEqual(constraintLiterals('tutors_subjects_check'), allSubjects);
    assert.deepEqual(constraintLiterals('tutor_alerts_subjects_check'), allSubjects);
    assert.equal(constraintLiterals('tutors_subjects_check').includes('פילאטיס'), false);
    const fnAt = sql.indexOf('fitness_subjects text[] := array[');
    const fnEnd = sql.indexOf('];', fnAt);
    assert.deepEqual(sqlLiterals(sql.slice(fnAt, fnEnd)), [...FITNESS_SUBJECTS]);
    assert.match(sql, /where is_demo/);
    assert.match(sql, /position\('פילאטיס מזרן' in bio\) = 0/);
  });

  it('keeps tutor_alert_matches private and adds no policy or grant', () => {
    assert.equal(/create policy|enable row level security|grant /i.test(sql), false);
    assert.match(sql, /security definer/);
    assert.match(sql, /set search_path = ''/);
    assert.match(sql, /revoke all on function public\.tutor_alert_matches\(uuid, uuid\) from public, anon, authenticated;/);
    assert.equal(/tutors_available_week|tutors_levels_check|tutor_alerts_domain_check/.test(sql), false);
  });
});
