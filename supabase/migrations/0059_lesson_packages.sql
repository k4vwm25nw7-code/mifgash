-- Display-only punch cards on a service ("כרטיסייה של 10 ב-₪1,600").
-- Both columns stay null together, or both are positive integers.
-- Booking, free_slots_at and tutors.price_ils keep using price_ils only;
-- nothing here reads the package columns.

alter table public.lesson_types
  add column package_sessions integer,
  add column package_price_ils integer,
  add constraint lesson_types_package_check check (
    (package_sessions is null and package_price_ils is null)
    or (package_sessions between 1 and 999 and package_price_ils between 1 and 10000000)
  );

grant select (package_sessions, package_price_ils) on public.lesson_types to anon, authenticated;
grant insert (package_sessions, package_price_ils) on public.lesson_types to authenticated;
grant update (package_sessions, package_price_ils) on public.lesson_types to authenticated;
