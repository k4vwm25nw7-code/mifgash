-- Test tutors (throwaway e2e/RLS users) must never be listed publicly, even while a test run is in progress.
-- tutors.is_test is set from the owner's email (public.is_throwaway_test_email, migration 0030).
-- Browser requests from the production site carry its Origin header; those never see test tutors.
-- Requests without that Origin (localhost e2e, node RLS tests) still see them, so the suites keep working.

alter table public.tutors
  add column is_test boolean not null default false;

create or replace function public.tutors_set_is_test()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.is_test := public.is_throwaway_test_email((select u.email from auth.users u where u.id = new.id));
  return new;
end;
$$;

revoke all on function public.tutors_set_is_test() from public, anon, authenticated;

create trigger tutors_set_is_test
  before insert on public.tutors
  for each row execute function public.tutors_set_is_test();

update public.tutors t
set is_test = true
from auth.users u
where u.id = t.id
  and public.is_throwaway_test_email(u.email);

-- True unless the request comes from the live site in a browser.
create or replace function public.test_tutors_visible()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'origin', '')
    <> 'https://k4vwm25nw7-code.github.io';
$$;

revoke all on function public.test_tutors_visible() from public;
grant execute on function public.test_tutors_visible() to anon, authenticated;

drop policy tutors_select_approved_anon on public.tutors;
create policy tutors_select_approved_anon on public.tutors
  for select to anon
  using (status = 'approved' and (not is_test or (select public.test_tutors_visible())));

drop policy tutors_select_authenticated on public.tutors;
create policy tutors_select_authenticated on public.tutors
  for select to authenticated
  using (
    (status = 'approved' and (not is_test or (select public.test_tutors_visible())))
    or id = (select auth.uid())
    or (select public.is_admin())
  );
