-- Custom service durations. lesson_types.minutes was 30–180 on a 15-minute
-- grid. A pro can now pick any length from 10 to 300 minutes in steps of 5.
-- Existing rows are on that old grid, so they stay valid. Slot generation
-- already reads lesson_types.minutes (free_slots_at, create_booking);
-- computeSlots takes the same number. Weekly series minutes stay on their
-- own list.

alter table public.lesson_types
  drop constraint lesson_types_minutes_check,
  add constraint lesson_types_minutes_check
    check (minutes between 10 and 300 and minutes % 5 = 0);
