-- WhatsApp templates resubmitted to Meta on 2026-12-18. Additive data change:
-- service-only whatsapp_templates rows get a new body and Content SID. No table,
-- column, grant, policy or auth change, and nothing is deleted.
-- Meta refused four bodies (a variable at the end, or too little fixed text for
-- the variables); they were rewritten under new leenk_*_v2 names with the same
-- variables in the same order. The weekly digest v2 body is longer for the same
-- reason (Twilio name leenk_tutor_weekly_digest_v3). The pending nudge keeps its
-- body and is submitted for the first time. Sending stays off until the edge
-- secret NOTIFY_WHATSAPP_ENABLED=true; the old Twilio templates are not deleted.

update public.whatsapp_templates t
set body = v.body, updated_at = now()
from (values
  ('tutor_booking_confirmed', $wa$נקבע ביומן שלך ב־Leenk שיעור {{1}} בתאריך {{2}} בשעה {{3}}. את פרטי השיעור אפשר לראות בלוח הניהול.$wa$),
  ('family_confirmed', $wa$השיעור עם {{1}} שנקבע {{2}} אושר. המועד הוא {{3}} בשעה {{4}}. את כל פרטי השיעור אפשר לראות בעמוד השיעורים שלי ב־Leenk.$wa$),
  ('family_auto_declined', $wa$הבקשה לשיעור {{1}} עם {{2}} נסגרה כי לא התקבלה תשובה בזמן. המועד היה {{3}} בשעה {{4}}. אפשר לבחור מועד אחר ב־Leenk.$wa$),
  ('family_tutor_rescheduled', $wa$השיעור עם {{1}} שנקבע {{2}} הועבר למועד חדש: {{3}} בשעה {{4}}. את כל פרטי השיעור אפשר לראות בעמוד השיעורים שלי ב־Leenk.$wa$),
  ('tutor_weekly_digest_v2', $wa$שלום {{1}}, הסיכום השבועי שלך ב־Leenk מוכן. בשבוע שעבר: {{2}}, עם הכנסה של {{3}} שקלים. בשבוע הקרוב: {{4}}, עם צפי הכנסה של {{5}} שקלים. {{6}} את הסיכום המלא, עם השיעורים והשעות הפנויות, אפשר לראות כאן: {{7}} אפשר לכבות את הסיכום השבועי בפרופיל.$wa$)
) as v (key, body)
where t.key = v.key;

update public.whatsapp_templates t
set content_sid = v.content_sid, updated_at = now()
from (values
  ('tutor_booking_confirmed', 'HX03394e9a1280e8e4325f92c5767ab0f6'),
  ('family_confirmed', 'HXeffb8b2146d154ede29eeb039ab8b272'),
  ('family_auto_declined', 'HXcd1e5fe2a1fe35f7dc5a231ce57fc3f1'),
  ('family_tutor_rescheduled', 'HX2666573a9d8baa7614e97151667190fb'),
  ('tutor_pending_nudge', 'HX391c48475a9a574dfb92c3a1738841ef'),
  ('tutor_weekly_digest_v2', 'HX03b09e000f03176fce65794365791158')
) as v (key, content_sid)
where t.key = v.key;
