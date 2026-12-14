-- Tutor approval email: one outbox row on first transition to approved; drained by send-tutor-notices.

create table public.tutor_approval_emails (
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  channel text not null default 'email' check (channel in ('email')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  primary key (tutor_id, channel)
);

alter table public.tutor_approval_emails enable row level security;
revoke all on public.tutor_approval_emails from anon, authenticated;

create or replace function public.tutor_approval_enqueue(p_tutor_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.tutors t where t.id = p_tutor_id and t.is_demo) then
    return;
  end if;
  insert into public.tutor_approval_emails (tutor_id, channel)
  values (p_tutor_id, 'email')
  on conflict do nothing;
end;
$$;

revoke all on function public.tutor_approval_enqueue(uuid) from public, anon, authenticated;

create or replace function public.tutors_enqueue_alert_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    perform public.tutor_alerts_enqueue_for_tutor(new.id);
    perform public.tutor_approval_enqueue(new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.tutors_enqueue_alert_emails() from public, anon, authenticated;