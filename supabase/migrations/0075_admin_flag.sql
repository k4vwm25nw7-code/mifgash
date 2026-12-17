-- Admin as an independent flag, so a tutor login can also be an admin.
-- Additive: one new column on profiles (default false, select-only grant),
-- a guard trigger, is_admin() also honours the flag, two WhatsApp template
-- rows without a Content SID, and delivered_to on the two admin outboxes.
-- No existing policy is replaced; every policy that calls is_admin() keeps
-- its text.
--
-- Clients cannot write the flag: authenticated has no insert grant on
-- profiles and no update grant on this column, and the trigger below also
-- refuses any change made under an anon or authenticated JWT (including
-- through security definer functions). It is set by the operator only.

alter table public.profiles
  add column is_admin boolean not null default false;

comment on column public.profiles.is_admin is
  'Admin rights independent of role (a tutor may also be an admin). Set by the operator only; is_admin() is role = admin or this flag.';

grant select (is_admin) on public.profiles to authenticated;

create function public.profiles_guard_admin_flag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select auth.role()), '') in ('anon', 'authenticated')
     and new.is_admin is distinct from (case when tg_op = 'INSERT' then false else old.is_admin end) then
    raise exception 'admin flag is read-only' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.profiles_guard_admin_flag() from public, anon, authenticated;

create trigger profiles_guard_admin_flag
  before insert or update on public.profiles
  for each row execute function public.profiles_guard_admin_flag();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and (role = 'admin' or is_admin)
  );
$$;

-- Admin notices now also reach every admin login (WhatsApp, email, or in the
-- app); a retry skips the logins already done.
alter table public.admin_tutor_notice_emails add column delivered_to uuid[];
alter table public.content_report_emails add column delivered_to uuid[];

comment on column public.admin_tutor_notice_emails.delivered_to is
  'Admin logins already done when a send to another recipient failed; skipped on retry.';
comment on column public.content_report_emails.delivered_to is
  'Admin logins already done when a send to another recipient failed; skipped on retry.';

insert into public.whatsapp_templates (key, body) values
  ('admin_new_tutor', $wa$פרופיל בעל מקצוע חדש ממתין לאישור: {{1}}. אפשר לאשר בעמוד הניהול במפגש.$wa$),
  ('admin_content_report', $wa$התקבל דיווח חדש על {{1}}, סיבה: {{2}}. הטיפול בעמוד הניהול במפגש.$wa$);
