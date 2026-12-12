/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  coverageSummary,
  coveredLocalities,
  distanceKm,
  normalizeHebrewSearch,
  searchLocalities,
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
    assert.equal(coverageSummary(ramatGan, 15, 0), 'מגיע עד 15 ק״מ מרמת גן');
    assert.equal(coverageSummary(ramatGan, 15, 3), 'מגיע עד 15 ק״מ מרמת גן ועוד 3 יישובים');
    assert.equal(coverageSummary(null, 15, 0), null);
  });
});