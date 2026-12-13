-- New-tutor email alerts: saved search filters per login, outbox on approval.
-- send-tutor-notices also drains tutor_alert_emails; unsubscribe-tutor-alert disables by token.

create table public.tutor_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  domain text check (domain in ('academic', 'music')),
  subjects text[] check (
    subjects is null or subjects <@ array[
      'מתמטיקה', 'אנגלית', 'לשון', 'פיזיקה', 'כימיה', 'ביולוגיה', 'היסטוריה', 'תנ"ך',
      'מדעי המחשב', 'אזרחות', 'ספרות', 'ערבית', 'פסיכומטרי כמותי', 'פסיכומטרי מילולי', 'אמירנט',
      'גיטרה', 'פסנתר', 'שירה', 'תופים', 'כינור', 'גיטרה בס', 'יוקולילי', 'סקסופון', 'חליל', 'תאוריה מוזיקלית'
    ]::text[]
  ),
  levels text[] check (
    levels is null or levels <@ array[
      'יסודי', 'חטיבת ביניים', 'בגרויות', 'פסיכומטרי', 'מתחילים', 'ממשיכים', 'מתקדמים'
    ]::text[]
  ),
  locality integer references public.localities (id),
  mode text check (mode in ('online', 'in_person')),
  max_price integer check (max_price is null or max_price > 0),
  active boolean not null default true,
  unsubscribe_token text not null default encode(gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now(),
  check (
    domain is not null
      or (subjects is not null and cardinality(subjects) > 0)
      or (levels is not null and cardinality(levels) > 0)
      or locality is not null
      or mode is not null
      or max_price is not null
  )
);

create index tutor_alerts_user_idx on public.tutor_alerts (user_id);
create unique index tutor_alerts_unsubscribe_token_idx on public.tutor_alerts (unsubscribe_token);

alter table public.tutor_alerts enable row level security;

revoke all on public.tutor_alerts from anon, authenticated;
grant select (id, user_id, domain, subjects, levels, locality, mode, max_price, active, created_at) on public.tutor_alerts to authenticated;
grant insert (domain, subjects, levels, locality, mode, max_price) on public.tutor_alerts to authenticated;
grant delete on public.tutor_alerts to authenticated;

create policy tutor_alerts_select_own on public.tutor_alerts
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy tutor_alerts_insert_own on public.tutor_alerts
  for insert to authenticated
  with check ((select auth.uid()) is not null);

create policy tutor_alerts_delete_own on public.tutor_alerts
  for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.tutor_alerts_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  new.user_id := v_uid;
  if (select count(*) from public.tutor_alerts a where a.user_id = v_uid and a.active) >= 5 then
    raise exception 'alert limit' using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function public.tutor_alerts_before_insert() from public, anon, authenticated;

create trigger tutor_alerts_before_insert
  before insert on public.tutor_alerts
  for each row execute function public.tutor_alerts_before_insert();

create table public.tutor_alert_emails (
  alert_id uuid not null references public.tutor_alerts (id) on delete cascade,
  tutor_id uuid not null references public.tutors (id) on delete cascade,
  channel text not null default 'email' check (channel in ('email')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  primary key (alert_id, tutor_id, channel)
);

alter table public.tutor_alert_emails enable row level security;
revoke all on public.tutor_alert_emails from anon, authenticated;

create or replace function public.is_throwaway_test_email(p_email text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_email, '') ~ '^test-(e2e|student|tutor|admin)-[0-9a-f-]{36}@example\.com$';
$$;

revoke all on function public.is_throwaway_test_email(text) from public, anon, authenticated;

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

  if a.locality is not null and coalesce(a.mode, '') <> 'online' then
    if a.mode = 'in_person' then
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

create or replace function public.tutor_alerts_enqueue_for_tutor(p_tutor_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tutor public.tutors%rowtype;
  v_tutor_email text;
  v_inserted integer;
begin
  select * into v_tutor from public.tutors where id = p_tutor_id for no key update;
  if not found or v_tutor.is_demo then
    return 0;
  end if;

  select u.email into v_tutor_email from auth.users u where u.id = p_tutor_id;
  if public.is_throwaway_test_email(v_tutor_email) then
    return 0;
  end if;

  insert into public.tutor_alert_emails (alert_id, tutor_id, channel)
  select a.id, p_tutor_id, 'email'
  from public.tutor_alerts a
  where a.active
    and a.user_id <> p_tutor_id
    and not public.is_throwaway_test_email((select u.email from auth.users u where u.id = a.user_id))
    and public.tutor_alert_matches(a.id, p_tutor_id)
  on conflict do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

revoke all on function public.tutor_alerts_enqueue_for_tutor(uuid) from public, anon, authenticated;

create or replace function public.tutors_enqueue_alert_emails()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    perform public.tutor_alerts_enqueue_for_tutor(new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.tutors_enqueue_alert_emails() from public, anon, authenticated;

create trigger tutors_enqueue_alert_emails
  after update of status on public.tutors
  for each row execute function public.tutors_enqueue_alert_emails();