-- Pending booking requests that the tutor did not answer are auto-declined after
-- 48 hours from creation or when the lesson start passes, whichever is sooner.
-- Families get one family_booking_emails row (kind auto_declined). Demo tutors and
-- tutor_id null are skipped. Disable:
-- select cron.unschedule('auto-decline-stale-requests');

alter table public.bookings drop constraint if exists bookings_cancel_reason_check;
alter table public.bookings
  add constraint bookings_cancel_reason_check
    check (cancel_reason in (
      'student_account_deleted',
      'student_cancelled',
      'tutor_cancelled',
      'rescheduled',
      'tutor_account_deleted',
      'auto_declined'
    ));

alter table public.family_booking_emails drop constraint if exists family_booking_emails_kind_check;
alter table public.family_booking_emails
  add constraint family_booking_emails_kind_check
    check (kind in (
      'confirmed',
      'declined',
      'tutor_cancelled',
      'tutor_rescheduled',
      'tutor_account_deleted',
      'auto_declined'
    ));

create or replace function public.auto_decline_stale_requests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rec record;
  v_booking public.bookings;
  v_last_tutor uuid;
  declined_count integer := 0;
begin
  v_last_tutor := null;

  for v_rec in
    select b.id, b.tutor_id
    from public.bookings as b
    inner join public.tutors as t on t.id = b.tutor_id and t.is_demo is false
    where b.status = 'pending'
      and b.tutor_id is not null
      and now() >= least(b.created_at + interval '48 hours', b.starts_at)
    order by b.tutor_id, b.id
  loop
    if v_last_tutor is distinct from v_rec.tutor_id then
      perform 1 from public.tutors as t where t.id = v_rec.tutor_id for no key update;
      v_last_tutor := v_rec.tutor_id;
    end if;

    select * into v_booking from public.bookings where id = v_rec.id for update;
    if not found or v_booking.status <> 'pending' then
      continue;
    end if;

    update public.bookings
    set status = 'declined', cancel_reason = 'auto_declined'
    where id = v_rec.id;

    insert into public.family_booking_emails (booking_id, kind, channel)
    values (v_rec.id, 'auto_declined', 'email')
    on conflict do nothing;

    declined_count := declined_count + 1;
  end loop;

  return declined_count;
end;
$$;

revoke all on function public.auto_decline_stale_requests() from public, anon, authenticated;

create extension if not exists pg_cron;

select cron.unschedule(j.jobid)
from cron.job as j
where j.jobname = 'auto-decline-stale-requests';

select cron.schedule(
  'auto-decline-stale-requests',
  '*/15 * * * *',
  $$select public.auto_decline_stale_requests();$$
);