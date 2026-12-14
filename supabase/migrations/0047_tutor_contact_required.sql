-- A tutor profile needs a phone or an email so students can get in touch
-- (tutorContactError in src/lib/domain.ts). A WhatsApp number alone does not
-- count. No data changes: live still has contact-less rows (old is_test
-- tutors), so this is a trigger, not a check constraint. A NOT VALID check is
-- still evaluated on every later UPDATE of such a row, which would break
-- admin_set_tutor_status, settings and photo saves on it.
--
-- The trigger fires on INSERT and on UPDATEs that name phone, email or
-- whatsapp, and checks only app clients (current_user anon/authenticated,
-- i.e. PostgREST). It is not security definer, so current_user is the caller:
-- service_role (seed, tests' admin client), security definer functions running
-- as their owner and plain postgres sessions are not checked.

create function public.tutors_require_contact()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated')
     and nullif(btrim(new.phone), '') is null
     and nullif(btrim(new.email), '') is null then
    raise exception 'tutor needs a phone or an email' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.tutors_require_contact() from public, anon, authenticated;

create trigger tutors_require_contact
  before insert or update of phone, email, whatsapp on public.tutors
  for each row execute function public.tutors_require_contact();
