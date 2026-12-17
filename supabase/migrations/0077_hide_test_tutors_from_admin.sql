-- Lane test logins (test-e2e210-… and every other test-<prefix>-<uuid>@example.com)
-- are not is_throwaway_test_email, so tutors_set_is_test left is_test false.
-- The insert trigger then queued admin_tutor_notice_emails, and send-tutor-notices
-- delivered that to real admins (email, WhatsApp, in-app) even after the row was
-- later flagged. is_admin() can also read every tutor, so those profiles showed
-- in admin lists and in search. Policies are not replaced: a 0036 throwaway
-- login and a localhost Origin still see is_test rows. The app filters is_test
-- for every other account. No rows are deleted.

create or replace function public.is_lane_test_email(p_email text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(coalesce(p_email, '')) ~ '^test-[a-z0-9]+-[0-9a-f-]{36}@example\.com$';
$$;

revoke all on function public.is_lane_test_email(text) from public, anon, authenticated;

comment on function public.is_lane_test_email(text) is
  'Throwaway and lane logins (test-<prefix>-<uuid>@example.com). Broader than is_throwaway_test_email, which stays the cron and 0036 pattern.';

create or replace function public.tutors_set_is_test()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.is_test := public.is_lane_test_email((select u.email from auth.users u where u.id = new.id));
  return new;
end;
$$;

revoke all on function public.tutors_set_is_test() from public, anon, authenticated;

create or replace function public.tutors_enqueue_admin_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_demo or new.is_test
     or public.is_lane_test_email((select u.email from auth.users u where u.id = new.id))
  then
    return new;
  end if;
  insert into public.admin_tutor_notice_emails (tutor_id, channel)
  values (new.id, 'email')
  on conflict do nothing;
  return new;
end;
$$;

revoke all on function public.tutors_enqueue_admin_notice() from public, anon, authenticated;

create or replace function public.tutors_enqueue_admin_resubmit_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> 'rejected' or new.status <> 'pending' or new.is_demo or new.is_test
     or public.is_lane_test_email((select u.email from auth.users u where u.id = new.id))
  then
    return new;
  end if;
  insert into public.admin_tutor_notice_emails (tutor_id, channel)
  values (new.id, 'email')
  on conflict (tutor_id, channel) do update
    set created_at = now(), claimed_at = null, sent_at = null, attempts = 0;
  return new;
end;
$$;

revoke all on function public.tutors_enqueue_admin_resubmit_notice() from public, anon, authenticated;

-- Flag lane tutors that were inserted while is_test stayed false.
-- The protected live profile and demo tutors are not test logins.
update public.tutors t
set is_test = true
from auth.users u
where u.id = t.id
  and t.id <> '502eec57-5d2c-4b5b-a2a2-c7bb6ad911aa'
  and t.is_demo = false
  and t.is_test = false
  and public.is_lane_test_email(u.email);

-- Stop unsent admin notices for test profiles. The sender claims rows whose
-- claimed_at is null and does not look at sent_at, so both are set. Not a delete.
update public.admin_tutor_notice_emails n
set claimed_at = coalesce(n.claimed_at, now()),
    sent_at = coalesce(n.sent_at, now())
from public.tutors t
where t.id = n.tutor_id
  and t.is_test
  and n.sent_at is null;

-- The app filters is_test for real accounts. The column was not selectable,
-- so that filter could not be expressed. No update grant.
grant select (is_test) on public.tutors to anon, authenticated;
