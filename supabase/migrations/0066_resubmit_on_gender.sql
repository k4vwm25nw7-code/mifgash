-- A gender-only save on a rejected profile is a profile edit, so it returns to
-- pending the same way the other profile columns do (0050). Replaces the
-- trigger function; the trigger itself is unchanged. No grants, policies, or
-- row changes.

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
    or new.gender is distinct from old.gender
  ) then
    new.status := 'pending';
    delete from public.tutor_rejection_reasons where tutor_id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.tutors_resubmit_rejected() from public, anon, authenticated;
