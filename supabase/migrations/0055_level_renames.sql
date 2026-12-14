-- Level options (domain.ts MUSIC_LEVELS / FITNESS_LEVELS / LEGACY_LEVEL_RENAMES).
-- Music and fitness share the three-step set מתחילים, מתקדמים, מקצוענים.
-- Stored values are renamed by position in a single pass, so nothing is
-- mapped twice: ממשיכים -> מתקדמים and the old מתקדמים -> מקצוענים, on tutors
-- and on saved alerts. Then the level checks are replaced (ממשיכים out,
-- מקצוענים in). Academic levels, policies and grants are unchanged.
-- Re-running is a no-op: the rename runs only while the tutors level check
-- still allows ממשיכים, i.e. before this migration's new check exists.

do $$
begin
  if position('ממשיכים' in (
    select pg_get_constraintdef(c.oid)
    from pg_constraint c
    where c.conrelid = 'public.tutors'::regclass and c.conname = 'tutors_levels_check'
  )) = 0 then
    return;
  end if;

  alter table public.tutors drop constraint tutors_levels_check;
  alter table public.tutor_alerts drop constraint tutor_alerts_levels_check;

  -- A pure vocabulary rename must not send rejected tutors back to review.
  alter table public.tutors disable trigger tutors_resubmit_rejected;

  update public.tutors
  set levels = array(
    select case l when 'ממשיכים' then 'מתקדמים' when 'מתקדמים' then 'מקצוענים' else l end
    from unnest(levels) with ordinality as u(l, ord)
    order by ord
  )
  where levels && array['ממשיכים', 'מתקדמים']::text[];

  alter table public.tutors enable trigger tutors_resubmit_rejected;

  update public.tutor_alerts
  set levels = array(
    select case l when 'ממשיכים' then 'מתקדמים' when 'מתקדמים' then 'מקצוענים' else l end
    from unnest(levels) with ordinality as u(l, ord)
    order by ord
  )
  where levels && array['ממשיכים', 'מתקדמים']::text[];

  alter table public.tutors
    add constraint tutors_levels_check
    check (levels <@ array[
      'יסודי',
      'חטיבת ביניים',
      'בגרויות',
      'פסיכומטרי',
      'השכלה גבוהה',
      'מתחילים',
      'מתקדמים',
      'מקצוענים',
      'גיל הזהב',
      'אחרי לידה'
    ]::text[]);

  alter table public.tutor_alerts
    add constraint tutor_alerts_levels_check check (
      levels is null or levels <@ array[
        'יסודי', 'חטיבת ביניים', 'בגרויות', 'פסיכומטרי', 'השכלה גבוהה',
        'מתחילים', 'מתקדמים', 'מקצוענים', 'גיל הזהב', 'אחרי לידה'
      ]::text[]
    );
end;
$$;
