-- Every new login has a phone. Sign-in is by SMS code only, so a login gets a
-- session only after GoTrue verifies that phone. A row without a phone (email
-- sign-up, OAuth, anonymous) is refused before it is written, so no email is
-- sent and no profile or family is created.
-- Exempt: addresses at the reserved example.com domain (RFC 2606), which no one
-- can receive mail at. These are the throwaway test logins and the demo tutors,
-- created by service-role scripts.
-- Additive: one new function and one new trigger. No existing policy, grant or
-- trigger changes; existing rows are not touched (cleanup is
-- scripts/delete-phoneless-users.mjs).

create function public.auth_users_require_phone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(new.phone, '') = ''
     and lower(coalesce(new.email, '')) !~ '@example\.com$' then
    raise exception 'phone required' using errcode = '23514';
  end if;
  return new;
end;
$$;

comment on function public.auth_users_require_phone() is
  'Refuses a new auth user without a phone, except reserved @example.com test and demo logins.';

revoke all on function public.auth_users_require_phone() from public, anon, authenticated;

create trigger auth_users_require_phone
  before insert on auth.users
  for each row execute function public.auth_users_require_phone();
