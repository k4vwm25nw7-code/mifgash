/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import {
  activeFilterCount,
  CATEGORY_TEMPLATES,
  DAY_END_MIN,
  DAY_START_MIN,
  DOMAIN_KEYS,
  domainTerms,
  FITNESS_LEVELS,
  FITNESS_SUBJECTS,
  hasActiveFilters,
  LESSON_MINUTES,
  LEVELS,
  levelsOf,
  MUSIC_LEVELS,
  MUSIC_SUBJECTS,
  parseDomain,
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
  it('lists the fitness subjects and levels and maps them to the fitness domain', () => {
    assert.deepEqual(FITNESS_SUBJECTS, [
      'אימון כוח',
      'אימון פונקציונלי',
      'ירידה במשקל',
      'ריצה',
      'פילאטיס',
      'יוגה',
      'שיקום אחרי פציעה',
    ]);
    assert.deepEqual(FITNESS_LEVELS, ['מתחילים', 'ממשיכים', 'גיל הזהב', 'אחרי לידה']);
    assert.deepEqual(DOMAIN_KEYS, ['academic', 'music', 'fitness']);
    assert.equal(subjectsOf('fitness'), FITNESS_SUBJECTS);
    assert.equal(levelsOf('fitness'), FITNESS_LEVELS);
    assert.deepEqual(tutorDomains(['יוגה', 'גיטרה', 'מתמטיקה']), ['academic', 'music', 'fitness']);
    assert.deepEqual(tutorDomains(['פילאטיס']), ['fitness']);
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
    assert.equal(subjectLevelError(['פילאטיס'], ['גיל הזהב']), null);
    assert.equal(subjectLevelError(['יוגה'], ['מתחילים']), null);
    assert.equal(subjectLevelError(['גיטרה'], ['מתחילים']), null);
    assert.equal(subjectLevelError(['גיטרה', 'ריצה'], ['ממשיכים']), null);
  });

  it('asks for a level of each chosen domain and refuses levels without their domain', () => {
    assert.equal(subjectLevelError(['ריצה'], []), 'יש לבחור לפחות קהל יעד אחד לאימונים');
    assert.equal(subjectLevelError(['ריצה'], ['בגרויות']), 'יש לבחור לפחות קהל יעד אחד לאימונים');
    assert.equal(subjectLevelError(['ריצה', 'גיטרה'], ['גיל הזהב']), 'יש לבחור לפחות רמת נגינה אחת');
    assert.equal(subjectLevelError(['גיטרה'], ['מתחילים', 'אחרי לידה']), 'נבחר קהל יעד בלי תחום אימון');
    assert.equal(subjectLevelError(['מתמטיקה'], ['יסודי', 'מתקדמים']), 'נבחרה רמת נגינה בלי כלי נגינה');
    assert.equal(subjectLevelError(['קרוספיט'], ['מתחילים']), 'יש מקצוע שאינו ברשימה');
    assert.equal(subjectLevelError(['ריצה'], ['מקצוענים']), 'יש שלב שאינו ברשימה');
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
      assert.ok(!/\//.test(t.bio([])), `${d} bio has no slash forms`);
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
      ['בקרים א׳-ה׳ 06:00-10:00', 'ערבים א׳-ה׳ 17:00-21:00'],
    );
    const mornings = presetRules(['mornings'], f.hours);
    assert.deepEqual(
      mornings.map((r) => r.weekday),
      [0, 1, 2, 3, 4],
    );
    assert.deepEqual(mornings[0], { weekday: 0, start_min: 360, end_min: 600 });
    assert.deepEqual(presetRules([], f.hours), []);
  });

  it('fills the bio draft with the chosen subjects, or a blank', () => {
    assert.match(CATEGORY_TEMPLATES.fitness.bio(['פילאטיס', 'יוגה']), /מתמחים בפילאטיס, יוגה/);
    assert.match(CATEGORY_TEMPLATES.fitness.bio([]), /מתמחים ב___/);
  });

  it('detects overlapping weekly ranges and dedupes identical ones', () => {
    assert.equal(rulesOverlap([{ weekday: 1, start_min: 600, end_min: 720 }, { weekday: 1, start_min: 700, end_min: 800 }]), true);
    assert.equal(rulesOverlap([{ weekday: 1, start_min: 600, end_min: 720 }, { weekday: 1, start_min: 720, end_min: 800 }]), false);
    assert.equal(rulesOverlap([{ weekday: 1, start_min: 600, end_min: 720 }, { weekday: 2, start_min: 600, end_min: 720 }]), false);
    const twice = CATEGORY_TEMPLATES.fitness.hours.map((h) => ({ ...h, key: 'x' }));
    assert.equal(presetRules(['x'], [...twice, ...twice]).length, 10);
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
      'שלום! אפשר לראות את הפרופיל שלי ולקבוע אימון במפגש: https://x.test/t?id=a',
    );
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
      {
        column: 'subjects',
        operator: 'ov',
        value: '{"אימון כוח","אימון פונקציונלי","ירידה במשקל","ריצה","פילאטיס","יוגה","שיקום אחרי פציעה"}',
      },
    ]);
  });

  it('counts the week chip and keeps it out of saved alerts', () => {
    assert.equal(hasActiveFilters({ week: true }), true);
    assert.equal(hasActiveFilters({ week: false }), false);
    assert.equal(activeFilterCount({ week: true, mode: 'at_home', domain: 'fitness' }), 3);
    assert.deepEqual(browseQueryToAlertPayload({ week: true, domain: 'fitness', mode: 'at_home' }), {
      domain: 'fitness',
      mode: 'at_home',
    });
    assert.equal(alertSummary({ id: 'a', domain: 'fitness', mode: 'at_home' }), 'כושר · בבית בעל המקצוע');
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

  const allLevels = [...new Set([...LEVELS, ...MUSIC_LEVELS, ...FITNESS_LEVELS])];
  const allSubjects = [...SUBJECTS, ...MUSIC_SUBJECTS, ...FITNESS_SUBJECTS];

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
