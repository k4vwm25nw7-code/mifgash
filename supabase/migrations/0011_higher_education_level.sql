-- Extend tutors_levels_check with academic level השכלה גבוהה (domain.ts LEVELS).
-- Policies and grants are unchanged.

alter table public.tutors
  drop constraint tutors_levels_check;

alter table public.tutors
  add constraint tutors_levels_check
  check (levels <@ array[
    'יסודי',
    'חטיבת ביניים',
    'בגרויות',
    'פסיכומטרי',
    'השכלה גבוהה',
    'מתחילים',
    'ממשיכים',
    'מתקדמים'
  ]::text[]);