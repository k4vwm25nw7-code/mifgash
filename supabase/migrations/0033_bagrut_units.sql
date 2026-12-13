-- Bagrut unit levels per subject (tokens subject:units). Vocabulary matches BAGRUT_UNITS in src/lib/domain.ts.

alter table public.tutors
  add column bagrut_units text[] not null default '{}';

alter table public.tutors
  add constraint tutors_bagrut_units_check
  check (bagrut_units <@ array[
    'מתמטיקה:3', 'מתמטיקה:4', 'מתמטיקה:5',
    'אנגלית:3', 'אנגלית:4', 'אנגלית:5',
    'לשון:2',
    'ספרות:2', 'ספרות:5',
    'היסטוריה:2', 'היסטוריה:5',
    'תנ"ך:2', 'תנ"ך:5',
    'אזרחות:2', 'אזרחות:5',
    'פיזיקה:5',
    'כימיה:5',
    'ביולוגיה:5',
    'מדעי המחשב:3', 'מדעי המחשב:5',
    'ערבית:5'
  ]::text[]);

create or replace function public.tutors_bagrut_units_prune()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  t text;
  subj text;
  cleaned text[] := '{}';
begin
  if not ('בגרויות' = any (new.levels)) then
    new.bagrut_units := '{}';
    return new;
  end if;
  foreach t in array new.bagrut_units loop
    subj := split_part(t, ':', 1);
    if subj = any (new.subjects) then
      cleaned := array_append(cleaned, t);
    end if;
  end loop;
  new.bagrut_units := cleaned;
  return new;
end;
$$;

create trigger tutors_bagrut_units_prune
  before insert or update of subjects, levels, bagrut_units
  on public.tutors
  for each row execute function public.tutors_bagrut_units_prune();

grant select (bagrut_units) on public.tutors to anon, authenticated;
grant insert (bagrut_units) on public.tutors to authenticated;
grant update (bagrut_units) on public.tutors to authenticated;

-- Demo tutors: plausible bagrut units where they teach בגרויות (two left empty on purpose).
update public.tutors
set bagrut_units = case id
  when (select id from auth.users where email = 'demo-tutor-3@example.com') then array['ספרות:2', 'ספרות:5']
  when (select id from auth.users where email = 'demo-tutor-4@example.com') then array['מתמטיקה:4', 'מתמטיקה:5', 'מדעי המחשב:3', 'מדעי המחשב:5']
  when (select id from auth.users where email = 'demo-tutor-5@example.com') then array['היסטוריה:2', 'היסטוריה:5', 'אזרחות:2', 'תנ"ך:5']
  when (select id from auth.users where email = 'demo-tutor-9@example.com') then array['אנגלית:3', 'אנגלית:4', 'אנגלית:5']
  else bagrut_units
end
where is_demo = true
  and status = 'approved'
  and 'בגרויות' = any (levels);