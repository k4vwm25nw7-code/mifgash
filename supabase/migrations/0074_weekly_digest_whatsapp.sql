-- Weekly digest on WhatsApp (follow-up to 0071). Additive: one service-only
-- template row gets the new body and its Content SID. No table, column, grant,
-- policy or auth change. The body names only the pro's first name, the lesson
-- count and the link to the in-app summary (/weekly-summary).
--
-- The digest stays opt-in (tutors.weekly_digest_opt_in, default false, 0071).
-- send-tutor-notices sends it on WhatsApp only when NOTIFY_WHATSAPP_ENABLED is
-- 'true', the pro has a verified phone and profiles.whatsapp_opt_in, and Meta
-- approved the template; otherwise, and when the send fails, it goes by email.

update public.whatsapp_templates t
set body = v.body, content_sid = 'HXb68bb6be3afd2235d5f1c0683435fd76', updated_at = now()
from (values
  ('tutor_weekly_digest', $wa$שלום {{1}}, הסיכום השבועי שלך במפגש מוכן. מספר השיעורים בשבוע הקרוב: {{2}}. את השיעורים והשעות הפנויות אפשר לראות כאן: {{3}} אפשר לכבות את הסיכום השבועי בפרופיל.$wa$)
) as v (key, body)
where t.key = v.key;
