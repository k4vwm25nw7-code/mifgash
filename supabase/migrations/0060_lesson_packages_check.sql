-- 0059's check could pass for a half-filled card. `x between 1 and 999`
-- is null when x is null, and a CHECK constraint accepts null. Require both
-- columns to be null, or both to be non-null and inside the range.

alter table public.lesson_types
  drop constraint lesson_types_package_check,
  add constraint lesson_types_package_check check (
    (package_sessions is null and package_price_ils is null)
    or (
      package_sessions is not null
      and package_price_ils is not null
      and package_sessions between 1 and 999
      and package_price_ils between 1 and 10000000
    )
  );
