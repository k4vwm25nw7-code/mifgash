-- Optional pro gender for the "מגדר בעל המקצוע" search filter
-- (GENDER_FILTER_DOMAINS / TutorGender in src/lib/domain.ts).
-- Additive only: one nullable column, its check, and column grants matching
-- the other public profile columns. No policy, function or trigger changes;
-- existing rows stay null ("not stated"), which no gender filter matches.

alter table public.tutors
  add column if not exists gender text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.tutors'::regclass and conname = 'tutors_gender_check'
  ) then
    alter table public.tutors
      add constraint tutors_gender_check check (gender is null or gender in ('women', 'men'));
  end if;
end;
$$;

grant select (gender) on public.tutors to anon, authenticated;
grant insert (gender) on public.tutors to authenticated;
grant update (gender) on public.tutors to authenticated;
