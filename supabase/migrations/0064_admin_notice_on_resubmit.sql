-- Admin email when a rejected tutor edits the profile and goes back to pending
-- (0050). The 0038 trigger fires on insert only, and that row is already sent,
-- so a resubmitted profile waited without any notice. Re-arm the same outbox
-- row; send-tutor-notices drains it as before.

create or replace function public.tutors_enqueue_admin_resubmit_notice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> 'rejected' or new.status <> 'pending' or new.is_demo or new.is_test then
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

-- Not "update of status": the 0050 trigger sets the status on an update that
-- names only profile columns.
create trigger tutors_enqueue_admin_resubmit_notice
  after update on public.tutors
  for each row
  when (old.status = 'rejected' and new.status = 'pending')
  execute function public.tutors_enqueue_admin_resubmit_notice();
