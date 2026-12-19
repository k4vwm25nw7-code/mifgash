-- Saved new-tutor alerts also keep the pro gender and bagrut units of the
-- search (the "פנוי השבוע" chip is still not stored).
-- Additive: two nullable columns with checks, select/insert grants on them only,
-- and tutor_alert_matches replaced so the mail queue applies both, exactly as
-- browse does (tutorQueryFilters in src/lib/domain.ts). No policy change;
-- replacing the function keeps its revoked privileges. Existing rows have both
-- columns null and match as before.

alter table public.tutor_alerts
  add column if not exists gender text,
  add column if not exists bagrut_units text[];

alter table public.tutor_alerts
  drop constraint if exists tutor_alerts_gender_check;

alter table public.tutor_alerts
  add constraint tutor_alerts_gender_check check (gender is null or gender in ('women', 'men'));

alter table public.tutor_alerts
  drop constraint if exists tutor_alerts_bagrut_units_check;

-- Tokens are `<subject>:<units>`, as on tutors.bagrut_units.
alter table public.tutor_alerts
  add constraint tutor_alerts_bagrut_units_check check (
    bagrut_units is null
    or (
      cardinality(bagrut_units) between 1 and 40
      and array_position(bagrut_units, null) is null
      and array_to_string(bagrut_units, chr(10)) ~ '^([^\n]+:[0-9]+)(\n[^\n]+:[0-9]+)*$'
    )
  );

grant select (gender, bagrut_units) on public.tutor_alerts to authenticated;
grant insert (gender, bagrut_units) on public.tutor_alerts to authenticated;

-- Same as 0063, plus bagrut units and gender.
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
  v_subject text;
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

  -- Same rule as the browse filter (tutorQueryFilters): with בגרויות picked,
  -- a tutor who states units for a picked subject must offer one of the picked
  -- units; a tutor who states none for that subject still matches.
  if a.bagrut_units is not null and cardinality(a.bagrut_units) > 0
     and a.levels is not null and 'בגרויות' = any (a.levels) then
    for v_subject in
      select distinct substring(u from '^(.*):[0-9]+$') from unnest(a.bagrut_units) as u
    loop
      if v_subject is null or a.subjects is null or not (v_subject = any (a.subjects)) then
        continue;
      end if;
      if exists (
        select 1 from unnest(t.bagrut_units) as tu
        where substring(tu from '^(.*):[0-9]+$') = v_subject
      ) and not exists (
        select 1 from unnest(a.bagrut_units) as au
        where substring(au from '^(.*):[0-9]+$') = v_subject and au = any (t.bagrut_units)
      ) then
        return false;
      end if;
    end loop;
  end if;

  if a.gender is not null and t.gender is distinct from a.gender then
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
