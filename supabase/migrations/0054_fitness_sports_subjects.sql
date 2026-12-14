-- Fitness and sports subjects (domain.ts FITNESS_SUBJECT_GROUPS).
-- Renames the subject פילאטיס to פילאטיס מזרן on tutors (including demo rows
-- and their bios) and on saved alerts, then widens the subject checks and
-- the fitness vocabulary inside tutor_alert_matches. Levels, policies and
-- grants are unchanged. Idempotent: the old token is replaced only while it
-- is still an array element, and the checks are dropped before re-adding.

alter table public.tutors
  drop constraint if exists tutors_subjects_check;

-- Drop the check first: the new name is not in the 0053 list, and the old
-- name is not in the list added below.
update public.tutors
set subjects = (
  select array_agg(s order by ord)
  from (
    select s, min(ord) as ord
    from unnest(array_replace(subjects, 'פילאטיס', 'פילאטיס מזרן')) with ordinality as u(s, ord)
    group by s
  ) deduped
)
where 'פילאטיס' = any (subjects);

update public.tutors
set bio = replace(bio, 'פילאטיס', 'פילאטיס מזרן')
where is_demo
  and position('פילאטיס' in bio) > 0
  and position('פילאטיס מזרן' in bio) = 0;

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
    'קליסטניקס',
    'קרוספיט',
    'שיקום אחרי פציעה',
    'יוגה',
    'פילאטיס מזרן',
    'פילאטיס מכשירים',
    'ריצה',
    'שחייה',
    'אופניים',
    'טריאתלון',
    'טניס',
    'פאדל',
    'פיקלבול',
    'כדורסל',
    'כדורגל',
    'טיפוס/בולדרינג',
    'גלישת גלים',
    'סקייטבורד',
    'אגרוף',
    'קיקבוקס',
    'קרב מגע',
    'ג''יו-ג''יטסו ברזילאי'
  ]::text[]);

alter table public.tutor_alerts
  drop constraint if exists tutor_alerts_subjects_check;

update public.tutor_alerts
set subjects = (
  select array_agg(s order by ord)
  from (
    select s, min(ord) as ord
    from unnest(array_replace(subjects, 'פילאטיס', 'פילאטיס מזרן')) with ordinality as u(s, ord)
    group by s
  ) deduped
)
where subjects is not null and 'פילאטיס' = any (subjects);

alter table public.tutor_alerts
  add constraint tutor_alerts_subjects_check check (
    subjects is null or subjects <@ array[
      'מתמטיקה', 'אנגלית', 'לשון', 'פיזיקה', 'כימיה', 'ביולוגיה', 'היסטוריה', 'תנ"ך',
      'מדעי המחשב', 'אזרחות', 'ספרות', 'ערבית', 'פסיכומטרי כמותי', 'פסיכומטרי מילולי', 'אמירנט',
      'גיטרה', 'פסנתר', 'שירה', 'תופים', 'כינור', 'גיטרה בס', 'יוקולילי', 'סקסופון', 'חליל', 'תאוריה מוזיקלית',
      'אימון כוח', 'אימון פונקציונלי', 'ירידה במשקל', 'קליסטניקס', 'קרוספיט', 'שיקום אחרי פציעה',
      'יוגה', 'פילאטיס מזרן', 'פילאטיס מכשירים', 'ריצה', 'שחייה', 'אופניים', 'טריאתלון',
      'טניס', 'פאדל', 'פיקלבול', 'כדורסל', 'כדורגל', 'טיפוס/בולדרינג', 'גלישת גלים', 'סקייטבורד',
      'אגרוף', 'קיקבוקס', 'קרב מגע', 'ג''יו-ג''יטסו ברזילאי'
    ]::text[]
  );

-- Same as 0053, with the widened fitness subject list. Replacing the function
-- keeps its existing (revoked) privileges; the revoke below repeats that.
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
