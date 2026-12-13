-- Hourly deletion of throwaway test users left by killed test runs (same
-- email pattern as scripts/cleanup-test-users.mjs). Disable:
-- select cron.unschedule('cleanup-stale-test-users');

create or replace function public.cleanup_stale_test_users()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_count integer;
begin
  with doomed as (
    select u.id
    from auth.users as u
    where u.email ~ '^test-(e2e|student|tutor|admin)-[0-9a-f-]{36}@example\.com$'
      and u.created_at < now() - interval '2 hours'
      and not exists (
        select 1 from public.tutors as t where t.id = u.id and t.is_demo is true
      )
  ),
  removed as (
    delete from auth.users as u
    using doomed as d
    where u.id = d.id
    returning u.id
  )
  select count(*)::integer into deleted_count from removed;

  return deleted_count;
end;
$$;

revoke all on function public.cleanup_stale_test_users() from public, anon, authenticated;

create extension if not exists pg_cron;

select cron.unschedule(j.jobid)
from cron.job as j
where j.jobname = 'cleanup-stale-test-users';

select cron.schedule(
  'cleanup-stale-test-users',
  '17 * * * *',
  $$select public.cleanup_stale_test_users();$$
);