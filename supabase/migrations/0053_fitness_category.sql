-- Fitness category, phase 1 (domain.ts FITNESS_SUBJECTS / FITNESS_LEVELS).
-- Extends the tutor vocabulary checks and the saved-alert checks (domain
-- 'fitness', mode 'at_home'), teaches tutor_alert_matches both, and adds
-- tutors_available_week() for the "פנוי השבוע" chip. No table, column or
-- policy changes; existing grants are unchanged.

alter table public.tutors
  drop constraint tutors_subjects_check;

alter table public.tutors
  add constraint tutors_subjects_check
  check (subjects <@ array[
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
    'אימון כוח',
    'אימון פונקציונלי',
    'ירידה במשקל',
    'ריצה',
    'פילאטיס',
    'יוגה',
    'שיקום אחרי פציעה'
  ]::text[]);

alter table public.tutors
  drop constraint tutors_levels_check;

alter table public.tutors
  add constraint tutors_levels_check
  check (levels <@ array[
    'יסודי',
    'חטיבת ביניים',
    'בגרויות',
    'פסיכומטרי',
    'השכלה גבוהה',
    'מתחילים',
    'ממשיכים',
    'מתקדמים',
    'גיל הזהב',
    'אחרי לידה'
  ]::text[]);

-- Saved alerts mirror the browse filters. The level list also gains השכלה גבוהה,
-- which 0011 added to tutors but not to alerts.
alter table public.tutor_alerts
  drop constraint tutor_alerts_domain_check,
  drop constraint tutor_alerts_subjects_check,
  drop constraint tutor_alerts_levels_check,
  drop constraint tutor_alerts_mode_check;

alter table public.tutor_alerts
  add constraint tutor_alerts_domain_check check (domain in ('academic', 'music', 'fitness')),
  add constraint tutor_alerts_subjects_check check (
    subjects is null or subjects <@ array[
      'מתמטיקה', 'אנגלית', 'לשון', 'פיזיקה', 'כימיה', 'ביולוגיה', 'היסטוריה', 'תנ"ך',
      'מדעי המחשב', 'אזרחות', 'ספרות', 'ערבית', 'פסיכומטרי כמותי', 'פסיכומטרי מילולי', 'אמירנט',
      'גיטרה', 'פסנתר', 'שירה', 'תופים', 'כינור', 'גיטרה בס', 'יוקולילי', 'סקסופון', 'חליל', 'תאוריה מוזיקלית',
      'אימון כוח', 'אימון פונקציונלי', 'ירידה במשקל', 'ריצה', 'פילאטיס', 'יוגה', 'שיקום אחרי פציעה'
    ]::text[]
  ),
  add constraint tutor_alerts_levels_check check (
    levels is null or levels <@ array[
      'יסודי', 'חטיבת ביניים', 'בגרויות', 'פסיכומטרי', 'השכלה גבוהה',
      'מתחילים', 'ממשיכים', 'מתקדמים', 'גיל הזהב', 'אחרי לידה'
    ]::text[]
  ),
  add constraint tutor_alerts_mode_check check (mode in ('online', 'in_person', 'at_home'));

-- Same as 0030 plus the fitness domain and mode 'at_home' (at-home tutors teach
-- in person, so a locality must be in their coverage, as for 'in_person').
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
  academic_subjects text[] := array[
    'מתמטיקה', 'אנגלית', 'לשון', 'פיזיקה', 'כימיה', 'ביולוגיה', 'היסטוריה', 'תנ"ך',
    'מדעי המחשב', 'אזרחות', 'ספרות', 'ערבית', 'פסיכומטרי כמותי', 'פסיכומטרי מילולי', 'אמירנט'
  ];
  music_subjects text[] := array[
    'גיטרה', 'פסנתר', 'שירה', 'תופים', 'כינור', 'גיטרה בס', 'יוקולילי', 'סקסופון', 'חליל', 'תאוריה מוזיקלית'
  ];
  fitness_subjects text[] := array[
    'אימון כוח', 'אימון פונקציונלי', 'ירידה במשקל', 'ריצה', 'פילאטיס', 'יוגה', 'שיקום אחרי פציעה'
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

  if a.mode = 'online' and not t.online then
    return false;
  end if;
  if a.mode = 'in_person' and not t.in_person then
    return false;
  end if;
  if a.mode = 'at_home' and not t.at_home then
    return false;
  end if;

  if a.locality is not null and coalesce(a.mode, '') <> 'online' then
    if a.mode in ('in_person', 'at_home') then
      if not (a.locality = any (t.coverage_locality_ids)) then
        return false;
      end if;
    elsif not (t.online or (t.in_person and a.locality = any (t.coverage_locality_ids))) then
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

-- "פנוי השבוע": tutors with a free slot on any of the next 7 Israel days
-- (today included). Security invoker: visibility, demo and test-tutor rules
-- come from tutors_available_on, which runs as its owner. Browsing is public,
-- so anon may call it, like tutors_available_on.
create function public.tutors_available_week()
returns setof uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select distinct a.id
  from generate_series(0, 6) as g (n)
  cross join lateral public.tutors_available_on((now() at time zone 'Asia/Jerusalem')::date + g.n) as a (id);
$$;

revoke all on function public.tutors_available_week() from public;
grant execute on function public.tutors_available_week() to anon, authenticated;
