-- Weekly digest: a second WhatsApp body that names the past week (lessons
-- held and shekels marked paid) and the coming week (lessons and expected
-- shekels). Additive: one new service-only template row. No table, column,
-- grant, policy or auth change, and nothing is deleted.
--
-- tutor_weekly_digest keeps its approved Content SID and its three variables.
-- send-tutor-notices uses this row only after a Content SID is stored for it.
-- Until then the Sunday message still goes out on the approved template, and
-- the email and the in-app notice already include both weeks.

insert into public.whatsapp_templates (key, body) values
  ('tutor_weekly_digest_v2', $wa$שלום {{1}}, הסיכום השבועי שלך ב־Leenk. שבוע שעבר: {{2}}, הכנסה {{3}} שקלים. שבוע קרוב: {{4}}, צפי {{5}} שקלים. {{6}} לסיכום המלא: {{7}} אפשר לכבות את הסיכום השבועי בפרופיל.$wa$)
on conflict (key) do nothing;
