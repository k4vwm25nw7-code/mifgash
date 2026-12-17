-- Weekly digest with the past week and the coming week (follow-up to 0071/0074).
-- Additive: one new service-only whatsapp_templates row. No table, column,
-- grant, policy or auth change; no existing row is updated or deleted (the
-- update below only fills the SID of the new row), and the older
-- tutor_weekly_digest row stays as it is.
--
-- The body names only the pro's first name, the two week totals (lesson
-- counts and shekels, plus cancellations or waiting requests when there are
-- any) and the link to the in-app summary (/weekly-summary).
-- send-tutor-notices uses this template only after Meta approved it (checked
-- through the Twilio Content API on each run); until then it keeps sending the
-- older tutor_weekly_digest template, and the email has both weeks.

insert into public.whatsapp_templates (key, body) values
  ('tutor_weekly_digest_v2', $wa$שלום {{1}}, הסיכום השבועי שלך ב־Leenk מוכן. בשבוע שעבר: {{2}}. בשבוע הקרוב: {{3}}. כל הפרטים באפליקציה: {{4}} אפשר לכבות את הסיכום השבועי בפרופיל.$wa$)
on conflict (key) do nothing;

-- The Content SID of the row above (submitted to WhatsApp for approval).
update public.whatsapp_templates
set content_sid = 'HXc90826a655524a84da20003e0d4cb3ce', updated_at = now()
where key = 'tutor_weekly_digest_v2' and content_sid is null;
