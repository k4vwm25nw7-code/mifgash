-- Additive: per-recipient progress on the family notice outboxes, and neutral
-- copy for two WhatsApp templates.
--
-- delivered_to holds the logins that already got (or had nothing to receive)
-- a family notice or lesson reminder when a later recipient failed. The claim
-- is released with it, so a retry reaches only the rest. Null means nobody yet.
-- Both tables stay service_role only (RLS on, no policies, no grants).
--
-- The two bodies no longer say "מורה" for every category. Approved WhatsApp
-- content cannot be edited, so the SIDs are cleared: those two notices go by
-- email until scripts/twilio-create-templates.ts creates the _v2 templates.

alter table public.family_booking_emails add column delivered_to uuid[];
alter table public.lesson_reminder_emails add column delivered_to uuid[];

comment on column public.family_booking_emails.delivered_to is
  'Recipients already done when a send to another recipient failed; skipped on retry.';
comment on column public.lesson_reminder_emails.delivered_to is
  'Recipients already done when a send to another recipient failed; skipped on retry.';

update public.whatsapp_templates t
set body = v.body, content_sid = null, updated_at = now()
from (values
  ('family_tutor_account_deleted', $wa$השיעור עם {{1}} {{2}} בוטל כי החשבון של בעל המקצוע נמחק. המועד היה {{3}} בשעה {{4}}. אפשר לחפש בעל מקצוע אחר במפגש.$wa$),
  ('new_tutor_alert', $wa$פרופיל חדש שמתאים לסינון ששמרת: {{1}}. {{2}} אפשר לבטל את ההתראה במפגש.$wa$)
) as v (key, body)
where t.key = v.key;
