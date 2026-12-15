-- Several session locations on a saved new-tutor alert.
-- `modes` is the list: a tutor matches when they offer any of them.
-- `mode` stays for alerts saved as a single value. When `modes` is set it wins,
-- so an old row (mode set, modes null) matches exactly as before.
-- Additive column and grants. The "at least one filter" check is loosened so a
-- modes-only alert is valid; existing rows still pass. No policy change.
-- tutor_alert_matches is replaced so the mail queue ORs the list. Privileges
-- stay revoked.

alter table public.tutor_alerts
  add column if not exists modes text[];

alter table public.tutor_alerts
  drop constraint if exists tutor_alerts_modes_check;

alter table public.tutor_alerts
  add constraint tutor_alerts_modes_check check (
    modes is null
    or (
      cardinality(modes) between 1 and 3
      and modes <@ array['online', 'in_person', 'at_home']::text[]
      and array_position(modes, null) is null
    )
  );

-- A modes-only alert is a real filter. Loosen the "at least one criterion"
-- check; existing rows still satisfy it.
do $$
declare
  v_name text;
begin
  select c.conname into v_name
  from pg_constraint c
  where c.conrelid = 'public.tutor_alerts'::regclass
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%mode is not null%'
    and pg_get_constraintdef(c.oid) not ilike '%modes%';
  if v_name is not null then
    execute format('alter table public.tutor_alerts drop constraint %I', v_name);
  end if;
end;
$$;

alter table public.tutor_alerts
  drop constraint if exists tutor_alerts_has_filter;

alter table public.tutor_alerts
  add constraint tutor_alerts_has_filter check (
    domain is not null
    or (subjects is not null and cardinality(subjects) > 0)
    or (levels is not null and cardinality(levels) > 0)
    or locality is not null
    or mode is not null
    or (modes is not null and cardinality(modes) > 0)
    or max_price is not null
  );

grant select (modes) on public.tutor_alerts to authenticated;
grant insert (modes) on public.tutor_alerts to authenticated;

-- Same as 0054, except location: `modes` (else the legacy `mode`) matches when
-- the tutor offers any selected value. Online ignores a locality; in-person
-- and at-home must cover it. Replacing the function keeps its revoked privileges.
create or replace function public.tutor_alert_matches(p_alert_id uuid, p_tutor_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  a public.tutor_alerts%rowtype;
  t public.tutors%rowtype;
  v_modes text[];
  academic_subjects text[] := array[
    'מתמטיקה', 'אנגלית', 'לשון', 'פיזיקה', 'כימיה', 'ביולוגיה', 'היסטוריה', 'תנ"ך',
    'מדעי המחשב', 'אזרחות', 'ספרות', 'ערבית', 'פסיכומטרי כמותי', 'פסיכומטרי מילולי', 'אמירנט'
  ];
  music_subjects text[] := array[
    'גיטרה', 'פסנתר', 'שירה', 'תופים', 'כינור', 'גיטרה בס', 'יוקולילי', 'סקסופון', 'חליל', 'תאוריה מוזיקלית'
  ];
  fitness_subjects text[] := array[
    'אימון כוח', 'אימון פונקציונלי', 'ירידה במשקל', 'קליסטניקס', 'קרוספיט', 'שיקום אחרי פציעה',
    'יוגה', 'פילאטיס מזרן', 'פילאטיס מכשירים', 'ריצה', 'שחייה', 'אופניים', 'טריאתלון',
    'טניס', 'פאדל', 'פיקלבול', 'כדורסל', 'כדורגל', 'טיפוס/בולדרינג', 'גלישת גלים', 'סקייטבורד',
    'אגרוף', 'קיקבוקס', 'קרב מגע', 'ג''יו-ג''יטסו ברזילאי'
  ];
begin
  select * into a from public.tutor_alerts where id = p_alert_id;
  if not found or not a.active then
    return false;
  end if;
  select * into t from public.tutors where id = p_tutor_id;
  if not found then
    return false;
  end if;

  if a.domain = 'academic' and not (t.subjects && academic_subjects) then
    return false;
  end if;
  if a.domain = 'music' and not (t.subjects && music_subjects) then
    return false;
  end if;
  if a.domain = 'fitness' and not (t.subjects && fitness_subjects) then
    return false;
  end if;

  if a.subjects is not null and cardinality(a.subjects) > 0 and not (t.subjects && a.subjects) then
    return false;
  end if;
  if a.levels is not null and cardinality(a.levels) > 0 and not (t.levels && a.levels) then
    return false;
  end if;

  if a.modes is not null and cardinality(a.modes) > 0 then
    v_modes := a.modes;
  elsif a.mode is not null then
    v_modes := array[a.mode];
  end if;

  if v_modes is not null then
    if not (
      ('online' = any (v_modes) and t.online)
      or (
        'in_person' = any (v_modes)
        and t.in_person
        and (a.locality is null or a.locality = any (t.coverage_locality_ids))
      )
      or (
        'at_home' = any (v_modes)
        and t.at_home
        and (a.locality is null or a.locality = any (t.coverage_locality_ids))
      )
    ) then
      return false;
    end if;
  elsif a.locality is not null then
    if not (t.online or (t.in_person and a.locality = any (t.coverage_locality_ids))) then
      return false;
    end if;
  end if;

  if a.max_price is not null and t.price_ils > a.max_price then
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.tutor_alert_matches(uuid, uuid) from public, anon, authenticated;
