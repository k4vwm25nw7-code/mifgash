-- Rejected tutors resubmit on profile edit; optional admin rejection reason and email.

create table public.tutor_rejection_reasons (
  tutor_id uuid primary key references public.tutors (id) on delete cascade,
  reason text not null check (char_length(reason) >= 1 and char_length(reason) <= 500),
  updated_at timestamptz not null default now()
);

alter table public.tutor_rejection_reasons enable row level security;
revoke all on public.tutor_rejection_reasons from anon, authenticated;
grant select (tutor_id, reason) on public.tutor_rejection_reasons to authenticated;

create policy tutor_rejection_reasons_select on public.tutor_rejection_reasons
  for select to authenticated
  using (
    tutor_id = (select auth.uid())
    or (select public.is_admin())
  );

create table public.tutor_rejection_emails (
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  channel text not null default 'email' check (channel in ('email')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  primary key (tutor_id, channel)
);

alter table public.tutor_rejection_emails enable row level security;
revoke all on public.tutor_rejection_emails from anon, authenticated;

comment on column public.tutor_rejection_emails.attempts is 'failed = attempts >= 8 and sent_at is null';

create or replace function public.tutor_rejection_enqueue(p_tutor_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.tutors t where t.id = p_tutor_id and t.is_demo) then
    return;
  end if;
  insert into public.tutor_rejection_emails (tutor_id, channel)
  values (p_tutor_id, 'email')
  on conflict (tutor_id, channel) do update set
    created_at = now(),
    claimed_at = null,
    sent_at = null,
    attempts = 0;
end;
$$;

revoke all on function public.tutor_rejection_enqueue(uuid) from public, anon, authenticated;

drop function if exists public.admin_set_tutor_status(uuid, text);

create or replace function public.admin_set_tutor_status(
  p_tutor_id uuid,
  p_status text,
  p_rejection_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_status not in ('pending', 'approved', 'rejected') then
    raise exception 'invalid tutor status %', p_status using errcode = '22023';
  end if;
  v_reason := nullif(btrim(coalesce(p_rejection_reason, '')), '');
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'rejection reason too long' using errcode = '22023';
  end if;
  if p_status = 'approved'
     and not exists (select 1 from public.lesson_types where tutor_id = p_tutor_id) then
    raise exception 'tutor has no lesson types' using errcode = '23514';
  end if;
  update public.tutors set status = p_status where id = p_tutor_id;
  if not found then
    raise exception 'tutor not found' using errcode = 'P0002';
  end if;
  if p_status = 'rejected' then
    if v_reason is not null then
      insert into public.tutor_rejection_reasons (tutor_id, reason)
      values (p_tutor_id, v_reason)
      on conflict (tutor_id) do update set reason = excluded.reason, updated_at = now();
    else
      delete from public.tutor_rejection_reasons where tutor_id = p_tutor_id;
    end if;
    perform public.tutor_rejection_enqueue(p_tutor_id);
  else
    delete from public.tutor_rejection_reasons where tutor_id = p_tutor_id;
  end if;
end;
$$;

revoke all on function public.admin_set_tutor_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_tutor_status(uuid, text, text) to authenticated;

create or replace function public.tutors_resubmit_rejected()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> 'rejected' or new.status is distinct from old.status then
    return new;
  end if;
  if tg_op = 'UPDATE' and (
    new.display_name is distinct from old.display_name
    or new.photo_url is distinct from old.photo_url
    or new.bio is distinct from old.bio
    or new.subjects is distinct from old.subjects
    or new.levels is distinct from old.levels
    or new.bagrut_units is distinct from old.bagrut_units
    or new.regions is distinct from old.regions
    or new.online is distinct from old.online
    or new.in_person is distinct from old.in_person
    or new.phone is distinct from old.phone
    or new.email is distinct from old.email
    or new.whatsapp is distinct from old.whatsapp
    or new.base_locality_id is distinct from old.base_locality_id
    or new.radius_km is distinct from old.radius_km
    or new.extra_locality_ids is distinct from old.extra_locality_ids
    or new.excluded_locality_ids is distinct from old.excluded_locality_ids
    or new.at_home is distinct from old.at_home
  ) then
    new.status := 'pending';
    delete from public.tutor_rejection_reasons where tutor_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.tutors_resubmit_rejected() from public, anon, authenticated;

create trigger tutors_resubmit_rejected
  before update on public.tutors
  for each row execute function public.tutors_resubmit_rejected();