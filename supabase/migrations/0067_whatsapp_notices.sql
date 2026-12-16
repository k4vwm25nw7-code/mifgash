-- WhatsApp as the default user-notice channel, email as fallback.
-- Additive only: a defaulted profile column and a service-only template table.
-- Existing RLS policies, grants and auth triggers are unchanged. The column is
-- covered by profiles_select_own_or_admin and profiles_update_own.
-- Content SIDs stay null until scripts/twilio-create-templates.ts fills them.
-- Sending stays off until the edge secret NOTIFY_WHATSAPP_ENABLED=true.

alter table public.profiles
  add column whatsapp_opt_in boolean not null default true;

comment on column public.profiles.whatsapp_opt_in is
  'When true, lesson notices may go to a verified phone on WhatsApp. Email is the fallback.';

grant select (whatsapp_opt_in) on public.profiles to authenticated;
grant update (whatsapp_opt_in) on public.profiles to authenticated;

create table public.whatsapp_templates (
  key text primary key check (key ~ '^[a-z0-9_]{1,64}$'),
  content_sid text check (content_sid is null or content_sid ~ '^HX[0-9a-fA-F]{32}$'),
  body text not null check (char_length(body) between 1 and 1024),
  updated_at timestamptz not null default now()
);

comment on table public.whatsapp_templates is
  'Approved WhatsApp Content template SIDs. Service role only; no client policies.';

alter table public.whatsapp_templates enable row level security;

revoke all on public.whatsapp_templates from anon, authenticated;

insert into public.whatsapp_templates (key, body) values
  ('tutor_booking_pending', $wa$התקבלה בקשה לשיעור {{1}} בתאריך {{2}} בשעה {{3}}. יש לאשר או לדחות בלוח הניהול.$wa$),
  ('tutor_booking_confirmed', $wa$נקבע שיעור {{1}} בתאריך {{2}} בשעה {{3}}.$wa$),
  ('tutor_cancel_student', $wa$השיעור {{1}} בתאריך {{2}} בשעה {{3}} בוטל. השעה פנויה שוב ביומן.$wa$),
  ('tutor_cancel_account_deleted', $wa$השיעור בתאריך {{1}} בשעה {{2}} בוטל, כי החשבון שהזמין אותו נמחק. השעה פנויה שוב ביומן.$wa$),
  ('tutor_cancel_admin', $wa$השיעור בתאריך {{1}} בשעה {{2}} בוטל על ידי הנהלת מפגש. השעה פנויה שוב ביומן.$wa$),
  ('tutor_approved', $wa$הפרופיל שלך במפגש אושר. {{1}} הפרטים זמינים באפליקציה.$wa$),
  ('tutor_rejected', $wa$הפרופיל שלך במפגש לא אושר כרגע. {{1}} אפשר לערוך את הפרופיל ולשלוח אותו שוב לבדיקה.$wa$),
  ('family_confirmed', $wa$השיעור עם {{1}} {{2}} אושר. המועד הוא {{3}} בשעה {{4}}.$wa$),
  ('family_declined', $wa$הבקשה לשיעור עם {{1}} {{2}} לא אושרה. המועד היה {{3}} בשעה {{4}}. אפשר לנסות מועד אחר.$wa$),
  ('family_auto_declined', $wa$הבקשה לשיעור {{1}} עם {{2}} נסגרה כי לא התקבלה תשובה בזמן. המועד היה {{3}} בשעה {{4}}.$wa$),
  ('family_tutor_cancelled', $wa$השיעור עם {{1}} {{2}} בוטל. המועד היה {{3}} בשעה {{4}}. אפשר לנסות מועד אחר.$wa$),
  ('family_tutor_rescheduled', $wa$השיעור עם {{1}} {{2}} הועבר למועד חדש: {{3}} בשעה {{4}}.$wa$),
  ('family_tutor_account_deleted', $wa$השיעור עם {{1}} {{2}} בוטל כי חשבון המורה נמחק. המועד היה {{3}} בשעה {{4}}. אפשר לחפש מורה אחר.$wa$),
  ('lesson_reminder', $wa$תזכורת: {{1}} יש שיעור עם {{2}} {{3}} בתאריך {{4}} בשעות {{5}}. הפרטים במפגש.$wa$),
  ('new_tutor_alert', $wa$פרופיל מורה חדש שמתאים לסינון ששמרת: {{1}}. {{2}} אפשר לבטל את ההתראה במפגש.$wa$);
