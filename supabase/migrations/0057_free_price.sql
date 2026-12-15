-- Free services: a lesson type may cost 0 (e.g. an intro call).
--
-- lesson_types.price_ils and tutors.price_ils allowed only positive prices.
-- Both now allow 0; negatives stay rejected. tutors.price_ils is the "החל מ-"
-- price on search results: the lowest price above 0, or 0 when every lesson
-- type is free (startingPrice in domain.ts mirrors it). With no free lesson
-- types the value is unchanged (the plain minimum), so no row changes here.

alter table public.lesson_types
  drop constraint lesson_types_price_ils_check,
  add constraint lesson_types_price_ils_check check (price_ils >= 0);

alter table public.tutors
  drop constraint tutors_price_ils_check,
  add constraint tutors_price_ils_check check (price_ils >= 0);

-- Same lock order and body as 0004; only the price expression changes.
create or replace function public.lesson_types_sync_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.tutors t where t.id in (old.tutor_id, new.tutor_id) for no key update;
  update public.tutors t
  set price_ils = coalesce(
    (select min(lt.price_ils) from public.lesson_types lt where lt.tutor_id = t.id and lt.price_ils > 0),
    (select min(lt.price_ils) from public.lesson_types lt where lt.tutor_id = t.id)
  )
  where t.id in (old.tutor_id, new.tutor_id);
  return null;
end;
$$;

revoke all on function public.lesson_types_sync_price() from public, anon, authenticated;
