-- Academic level תיכון (domain.ts LEVELS), between חטיבת ביניים and בגרויות.
-- Widens the existing vocabulary checks. No policy, grant, or data change.

alter table public.tutors drop constraint tutors_levels_check;
alter table public.tutor_alerts drop constraint tutor_alerts_levels_check;

alter table public.tutors
  add constraint tutors_levels_check
  check (levels <@ array[
    'יסודי',
    'חטיבת ביניים',
    'תיכון',
    'בגרויות',
    'פסיכומטרי',
    'השכלה גבוהה',
    'מתחילים',
    'מתקדמים',
    'מקצוענים',
    'גיל הזהב',
    'אחרי לידה'
  ]::text[]);

alter table public.tutor_alerts
  add constraint tutor_alerts_levels_check check (
    levels is null or levels <@ array[
      'יסודי', 'חטיבת ביניים', 'תיכון', 'בגרויות', 'פסיכומטרי', 'השכלה גבוהה',
      'מתחילים', 'מתקדמים', 'מקצוענים', 'גיל הזהב', 'אחרי לידה'
    ]::text[]
  );
