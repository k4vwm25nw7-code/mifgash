/// <reference types="node" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { FITNESS_SUBJECTS, MUSIC_SUBJECTS, SUBJECTS } from '../../src/lib/domain.ts';

describe('migration 0063', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0063_alert_modes.sql', import.meta.url), 'utf8');

  it('adds a nullable modes column and does not delete rows or change policies', () => {
    assert.match(sql, /add column if not exists modes text\[\]/);
    assert.equal(/create policy|enable row level security|delete from/i.test(sql), false);
    assert.match(sql, /grant select \(modes\) on public\.tutor_alerts to authenticated;/);
    assert.match(sql, /grant insert \(modes\) on public\.tutor_alerts to authenticated;/);
    assert.equal(/grant .* to anon/i.test(sql), false);
    assert.match(sql, /modes <@ array\['online', 'in_person', 'at_home'\]::text\[\]/);
    assert.match(sql, /or \(modes is not null and cardinality\(modes\) > 0\)/);
  });

  it('keeps tutor_alert_matches private and ORs modes, with the legacy mode as a fallback', () => {
    assert.match(sql, /security definer/);
    assert.match(sql, /set search_path = ''/);
    assert.match(sql, /revoke all on function public\.tutor_alert_matches\(uuid, uuid\) from public, anon, authenticated;/);
    assert.match(sql, /if a\.modes is not null and cardinality\(a\.modes\) > 0 then/);
    assert.match(sql, /elsif a\.mode is not null then/);
    assert.match(sql, /'online' = any \(v_modes\) and t\.online/);
    assert.match(sql, /'at_home' = any \(v_modes\)/);
    assert.match(sql, /a\.locality is null or a\.locality = any \(t\.coverage_locality_ids\)/);
    const fnAt = sql.indexOf('fitness_subjects text[] := array[');
    const fnEnd = sql.indexOf('];', fnAt);
    const literals = [...sql.slice(fnAt, fnEnd).matchAll(/'(?:[^']|'')*'/g)].map((m) =>
      m[0].slice(1, -1).replace(/''/g, "'"),
    );
    assert.deepEqual(literals, [...FITNESS_SUBJECTS]);
    assert.ok(sql.includes(SUBJECTS[0]));
    assert.ok(sql.includes(MUSIC_SUBJECTS[0]));
  });
});
