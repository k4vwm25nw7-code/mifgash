-- Rename academic subject פסיכומטרי אנגלית to אמירנט (domain.ts SUBJECTS).
-- Policies and grants are unchanged.

alter table public.tutors
  drop constraint tutors_subjects_check;

update public.tutors
  set subjects = array_replace(subjects, 'פסיכומטרי אנגלית', 'אמירנט')
  where 'פסיכומטרי אנגלית' = any (subjects);

update public.tutors
  set bio = replace(bio, 'פסיכומטרי אנגלית', 'אמירנט')
  where is_demo and position('פסיכומטרי אנגלית' in bio) > 0;

alter table public.tutors
  add constraint tutors_subjects_check
  check (subjects <@ array[
    'מתמטיקה',
    'אנגלית',
    'לשון',
    'פיזיקה',
    'כימיה',
    'ביולוגיה',
    'היסטוריה',
    'תנ"ך',
    'מדעי המחשב',
    'אזרחות',
    'ספרות',
    'ערבית',
    'פסיכומטרי כמותי',
    'פסיכומטרי מילולי',
    'אמירנט',
    'גיטרה',
    'פסנתר',
    'שירה',
    'תופים',
    'כינור',
    'גיטרה בס',
    'יוקולילי',
    'סקסופון',
    'חליל',
    'תאוריה מוזיקלית'
  ]::text[]);