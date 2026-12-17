/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  coverageHeadline,
  coverageDetail,
  coverageSummary,
  coveredLocalities,
  distanceKm,
  cardPlaceLabel,
  distanceLabel,
  modeLabel,
  districtLabel,
  excludeLocality,
  extraLocalityCount,
  formatKm,
  includeLocality,
  localityMatch,
  localityNamesPreview,
  normalizeHebrewSearch,
  parseStoredLocality,
  pruneCoverageEdits,
  RADIUS_MAX_KM,
  RADIUS_MIN_KM,
  searchLocalities,
  snapRadius,
  teachingModeError,
  type CoverageEdits,
  type Locality,
} from '../../src/lib/domain.ts';

const ramatGan: Locality = {
  id: 8600,
  name_he: 'רמת גן',
  district: 'מרכז',
  population: 170000,
  lat: 32.082,
  lng: 34.81,
};
const givatayim: Locality = {
  id: 6300,
  name_he: 'גבעתיים',
  district: 'מרכז',
  population: 60000,
  lat: 32.07,
  lng: 34.81,
};
const telAviv: Locality = {
  id: 5000,
  name_he: 'תל אביב - יפו',
  district: 'תל אביב',
  population: 470000,
  lat: 32.08,
  lng: 34.78,
};
const haifa: Locality = {
  id: 4000,
  name_he: 'חיפה',
  district: 'חיפה',
  population: 280000,
  lat: 32.79,
  lng: 34.99,
};
const kiryatOno: Locality = {
  id: 2620,
  name_he: 'קריית אונו',
  district: 'מרכז',
  population: 38000,
  lat: 32.06,
  lng: 34.86,
};
const sample = [ramatGan, givatayim, telAviv, haifa, kiryatOno];

describe('distanceKm', () => {
  it('matches the haversine formula for a short hop', () => {
    const d = distanceKm(ramatGan.lat, ramatGan.lng, givatayim.lat, givatayim.lng);
    assert.ok(d > 0 && d < 3);
  });

  it('orders known city pairs by distance', () => {
    const near = distanceKm(ramatGan.lat, ramatGan.lng, givatayim.lat, givatayim.lng);
    const far = distanceKm(ramatGan.lat, ramatGan.lng, haifa.lat, haifa.lng);
    assert.ok(far > near);
    assert.ok(far > 80);
  });
});

describe('normalizeHebrewSearch', () => {
  it('folds קריית, quotes and hyphens', () => {
    assert.equal(normalizeHebrewSearch('קריית-אונו'), normalizeHebrewSearch('קרית אונו'));
    assert.equal(normalizeHebrewSearch('תנ״ך'), normalizeHebrewSearch('תנך'));
  });
});

describe('searchLocalities', () => {
  it('ranks prefix before substring and then by population', () => {
    const hits = searchLocalities('רמת ג', sample, 10);
    assert.equal(hits[0]?.id, ramatGan.id);
    const byWord = searchLocalities('יפו', sample, 10);
    assert.equal(byWord[0]?.id, telAviv.id);
  });

  it('finds קרית spelling for קריית names', () => {
    const hits = searchLocalities('קרית או', sample, 10);
    assert.equal(hits[0]?.id, kiryatOno.id);
  });
});

describe('coveredLocalities', () => {
  it('includes nearby places within radius but not far ones', () => {
    const covered = coveredLocalities(ramatGan, 15, sample, [], []);
    const ids = covered.map((l) => l.id);
    assert.ok(ids.includes(ramatGan.id));
    assert.ok(ids.includes(givatayim.id));
    assert.ok(!ids.includes(haifa.id));
  });

  it('adds extras and removes excluded', () => {
    const covered = coveredLocalities(ramatGan, 5, sample, [haifa.id], [givatayim.id]);
    const ids = covered.map((l) => l.id);
    assert.ok(ids.includes(haifa.id));
    assert.ok(!ids.includes(givatayim.id));
  });

  it('sorts by distance from base', () => {
    const covered = coveredLocalities(ramatGan, 20, sample, [], []);
    assert.equal(covered[0]?.id, ramatGan.id);
    for (let i = 1; i < covered.length; i++) {
      const prev = distanceKm(ramatGan.lat, ramatGan.lng, covered[i - 1].lat, covered[i - 1].lng);
      const cur = distanceKm(ramatGan.lat, ramatGan.lng, covered[i].lat, covered[i].lng);
      assert.ok(cur >= prev - 1e-9);
    }
  });
});

describe('coverageSummary', () => {
  it('formats Hebrew radius line and extras count', () => {
    assert.equal(coverageSummary(ramatGan, 15, 0), 'הגעה עד 15 ק״מ מרמת גן');
    assert.equal(coverageSummary(ramatGan, 15, 3), 'הגעה עד 15 ק״מ מרמת גן ועוד 3 יישובים');
    assert.equal(coverageSummary(ramatGan, 15, 1), 'הגעה עד 15 ק״מ מרמת גן ועוד יישוב אחד');
    assert.equal(coverageSummary(null, 15, 0), null);
  });
});
describe('extraLocalityCount', () => {
  it('counts only extras outside the radius', () => {
    // Givatayim and Tel Aviv are inside 15 km of Ramat Gan, Haifa is not.
    const all = [ramatGan, givatayim, telAviv, haifa];
    assert.equal(extraLocalityCount(ramatGan, 15, [givatayim.id, haifa.id, telAviv.id], all), 1);
    assert.equal(extraLocalityCount(ramatGan, 15, [ramatGan.id], all), 0);
    assert.equal(extraLocalityCount(ramatGan, 15, [], all), 0);
  });
  it('ignores unknown ids and counts every extra without a radius', () => {
    assert.equal(extraLocalityCount(ramatGan, 15, [999999, haifa.id], [ramatGan, haifa]), 1);
    assert.equal(extraLocalityCount(null, null, [givatayim.id, haifa.id], [givatayim, haifa]), 2);
  });
});

describe('coverageDetail', () => {
  it('shows the travel line under "הגעה" when there is a base locality', () => {
    assert.deepEqual(coverageDetail(ramatGan, 15, 1, ['מרכז']), {
      label: 'הגעה',
      value: 'הגעה עד 15 ק״מ מרמת גן ועוד יישוב אחד',
    });
  });
  it('falls back to the legacy regions under "אזורים" without a base or radius', () => {
    assert.deepEqual(coverageDetail(null, null, 0, ['מרכז', 'שרון']), { label: 'אזורים', value: 'מרכז, שרון' });
    assert.deepEqual(coverageDetail(ramatGan, null, 0, ['מרכז']), { label: 'אזורים', value: 'מרכז' });
  });
});

describe('snapRadius', () => {
  it('snaps to 5 km steps inside 5-50', () => {
    assert.equal(snapRadius(12), 10);
    assert.equal(snapRadius(13), 15);
    assert.equal(snapRadius(0), RADIUS_MIN_KM);
    assert.equal(snapRadius(-20), RADIUS_MIN_KM);
    assert.equal(snapRadius(51), RADIUS_MAX_KM);
    assert.equal(snapRadius(500), RADIUS_MAX_KM);
  });
});

describe('coverage edits', () => {
  const none: CoverageEdits = { extra_locality_ids: [], excluded_locality_ids: [] };

  it('excluding drops an extra and records the exclusion once', () => {
    const withExtra = includeLocality(none, haifa.id, false);
    assert.deepEqual(withExtra, { extra_locality_ids: [haifa.id], excluded_locality_ids: [] });
    const removed = excludeLocality(withExtra, haifa.id);
    assert.deepEqual(removed.extra_locality_ids, []);
    assert.deepEqual(excludeLocality(removed, haifa.id).excluded_locality_ids, [haifa.id]);
  });

  it('including lifts an exclusion and adds an extra only outside the radius', () => {
    const excluded = excludeLocality(none, givatayim.id);
    assert.deepEqual(includeLocality(excluded, givatayim.id, true), none);
    assert.deepEqual(includeLocality(includeLocality(none, haifa.id, false), haifa.id, false).extra_locality_ids, [
      haifa.id,
    ]);
  });

  it('round-trips with coveredLocalities', () => {
    let edits = excludeLocality(none, givatayim.id);
    edits = includeLocality(edits, haifa.id, false);
    const ids = coveredLocalities(ramatGan, 15, sample, edits.extra_locality_ids, edits.excluded_locality_ids).map(
      (l) => l.id,
    );
    assert.ok(ids.includes(haifa.id));
    assert.ok(!ids.includes(givatayim.id));
  });

  it('prune keeps exclusions inside the radius and extras outside it', () => {
    const edits: CoverageEdits = {
      extra_locality_ids: [haifa.id, givatayim.id, 999999],
      excluded_locality_ids: [telAviv.id, haifa.id],
    };
    assert.deepEqual(pruneCoverageEdits(edits, ramatGan, 15, sample), {
      extra_locality_ids: [haifa.id],
      excluded_locality_ids: [telAviv.id],
    });
    assert.deepEqual(pruneCoverageEdits(edits, null, null, sample), {
      extra_locality_ids: [haifa.id, givatayim.id, 999999],
      excluded_locality_ids: [],
    });
  });
});

describe('coverage copy', () => {
  it('headline handles zero, one and many', () => {
    assert.equal(coverageHeadline(0), 'עדיין אין יישובים בטווח');
    assert.equal(coverageHeadline(1), 'מגיע ליישוב אחד');
    assert.equal(coverageHeadline(37), 'מגיע ל-37 יישובים');
  });

  it('names preview adds an ellipsis only when names are cut', () => {
    assert.equal(localityNamesPreview(['גבעתיים', 'בני ברק'], 4), 'גבעתיים, בני ברק');
    assert.equal(localityNamesPreview(['א', 'ב', 'ג'], 2), 'א, ב…');
    assert.equal(localityNamesPreview([]), '');
  });

  it('labels CBS districts', () => {
    assert.equal(districtLabel('המרכז'), 'מחוז המרכז');
    assert.equal(districtLabel('תל אביב'), 'מחוז תל אביב');
    assert.equal(districtLabel('אזור יהודה ושומרון'), 'אזור יהודה ושומרון');
  });

  it('formats distances in whole km', () => {
    assert.equal(formatKm(0), 'פחות מק״מ');
    assert.equal(formatKm(3.6), '4 ק״מ');
  });
});

describe('teachingModeError', () => {
  it('needs a mode, and a base locality for in-person lessons', () => {
    assert.ok(teachingModeError({ online: false, in_person: false, base_locality_id: null }));
    assert.ok(teachingModeError({ online: true, in_person: true, base_locality_id: null }));
    assert.equal(teachingModeError({ online: true, in_person: false, base_locality_id: null }), null);
    assert.equal(teachingModeError({ online: false, in_person: true, base_locality_id: ramatGan.id }), null);
  });
});

describe('localityMatch', () => {
  const byId = new Map(sample.map((l) => [l.id, l]));
  const tutor = (t: Partial<Parameters<typeof localityMatch>[0]>) => ({
    online: false,
    in_person: true,
    base_locality_id: telAviv.id,
    coverage_locality_ids: [telAviv.id, ramatGan.id],
    ...t,
  });

  it('a tutor who travels to the locality gets the distance from their base', () => {
    const m = localityMatch(tutor({}), ramatGan, byId);
    assert.equal(m?.kind, 'covers');
    assert.ok(m?.kind === 'covers' && m.km !== null && Math.abs(m.km - distanceKm(telAviv.lat, telAviv.lng, ramatGan.lat, ramatGan.lng)) < 1e-9);
  });

  it('covering wins over online for hybrid tutors', () => {
    assert.equal(localityMatch(tutor({ online: true }), ramatGan, byId)?.kind, 'covers');
  });

  it('a hybrid tutor who does not reach the locality is an online match', () => {
    assert.deepEqual(localityMatch(tutor({ online: true }), haifa, byId), { kind: 'online' });
  });

  it('coverage without in-person lessons does not count', () => {
    assert.deepEqual(localityMatch(tutor({ online: true, in_person: false }), ramatGan, byId), { kind: 'online' });
    assert.equal(localityMatch(tutor({ in_person: false }), ramatGan, byId), null);
  });

  it('the distance is unknown without a base locality or its coordinates', () => {
    assert.deepEqual(localityMatch(tutor({ base_locality_id: null }), ramatGan, byId), { kind: 'covers', km: null });
    assert.deepEqual(localityMatch(tutor({ base_locality_id: 999999 }), ramatGan, byId), { kind: 'covers', km: null });
  });

  it('a legacy in-person tutor without coverage does not match', () => {
    assert.equal(localityMatch(tutor({ base_locality_id: null, coverage_locality_ids: [] }), ramatGan, byId), null);
  });
});

describe('distanceLabel', () => {
  it('rounds up to the next whole km', () => {
    assert.equal(distanceLabel(7.2), '~8 ק״מ ממך');
    assert.equal(distanceLabel(8), '~8 ק״מ ממך');
    assert.equal(distanceLabel(1), '~1 ק״מ ממך');
  });
  it('says less than a km below one', () => {
    assert.equal(distanceLabel(0), 'פחות מ-1 ק״מ ממך');
    assert.equal(distanceLabel(0.99), 'פחות מ-1 ק״מ ממך');
  });
});

describe('modeLabel', () => {
  it('names the lesson mode shown on the profile', () => {
    assert.equal(modeLabel({ online: true, in_person: true }), 'היברידי');
    assert.equal(modeLabel({ online: true, in_person: false }), 'אונליין');
    assert.equal(modeLabel({ online: false, in_person: true }), 'פרונטלי');
  });
});

describe('cardPlaceLabel', () => {
  it('keeps a distance and leaves the lesson mode off the card', () => {
    const tutor = { online: true, in_person: true, regions: ['חיפה'] };
    assert.equal(cardPlaceLabel(tutor, { kind: 'covers', km: 3.2 }), '~4 ק״מ ממך');
    assert.equal(cardPlaceLabel(tutor, { kind: 'online' }), null);
    assert.equal(cardPlaceLabel(tutor, { kind: 'covers', km: null }), null);
  });

  it('keeps a region and hides one that only repeats the mode', () => {
    assert.equal(
      cardPlaceLabel({ online: false, in_person: true, regions: ['מרכז', 'שרון'] }, null),
      'מרכז \u2066+1\u2069',
    );
    assert.equal(cardPlaceLabel({ online: true, in_person: false, regions: ['אונליין'] }, undefined), null);
    assert.equal(cardPlaceLabel({ online: false, in_person: true, regions: ['מרכז'] }, undefined), 'מרכז');
  });
});

describe('parseStoredLocality', () => {
  it('reads a stored CBS code', () => {
    assert.equal(parseStoredLocality('8600'), 8600);
    assert.equal(parseStoredLocality('70'), 70);
  });
  it('ignores missing or malformed values', () => {
    for (const raw of [null, undefined, '', '0', '-5', '12.5', '8600x', ' 8600', '1e3', '01', '1234567890']) {
      assert.equal(parseStoredLocality(raw), null, String(raw));
    }
  });
});
