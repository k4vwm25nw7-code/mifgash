-- Leenk brand on the nine WhatsApp templates that named מפגש as the product.
-- Additive: service-only whatsapp_templates rows get a new body and Content SID.
-- No table, column, grant, policy or auth change, and nothing is deleted.
-- The previous Twilio templates stay in the account until Meta approves these.
-- The lesson reminder keeps the same five variables; its first Leenk text was
-- rejected for length, so this one is a longer sentence (leenk_lesson_reminder_v2).

update public.whatsapp_templates t
set body = v.body, updated_at = now()
from (values
  ('tutor_cancel_admin', $wa$השיעור בתאריך {{1}} בשעה {{2}} בוטל על ידי הנהלת Leenk. השעה פנויה שוב ביומן.$wa$),
  ('tutor_approved', $wa$הפרופיל שלך ב־Leenk אושר. {{1}} הפרטים זמינים באפליקציה.$wa$),
  ('tutor_rejected', $wa$הפרופיל שלך ב־Leenk לא אושר כרגע. {{1}} אפשר לערוך את הפרופיל ולשלוח אותו שוב לבדיקה.$wa$),
  ('family_tutor_account_deleted', $wa$השיעור עם {{1}} {{2}} בוטל כי החשבון של בעל המקצוע נמחק. המועד היה {{3}} בשעה {{4}}. אפשר לחפש בעל מקצוע אחר ב־Leenk.$wa$),
  ('lesson_reminder', $wa$תזכורת מ־Leenk לשיעור הקרוב: {{1}} יש שיעור עם {{2}} {{3}} בתאריך {{4}} בשעות {{5}}. את הפרטים המלאים של השיעור אפשר לראות באפליקציה, ושם אפשר גם לעדכן את המועד.$wa$),
  ('new_tutor_alert', $wa$פרופיל חדש שמתאים לסינון ששמרת: {{1}}. {{2}} אפשר לבטל את ההתראה ב־Leenk.$wa$),
  ('tutor_weekly_digest', $wa$שלום {{1}}, הסיכום השבועי שלך ב־Leenk מוכן. מספר השיעורים בשבוע הקרוב: {{2}}. את השיעורים והשעות הפנויות אפשר לראות כאן: {{3}} אפשר לכבות את הסיכום השבועי בפרופיל.$wa$),
  ('admin_new_tutor', $wa$פרופיל בעל מקצוע חדש ממתין לאישור: {{1}}. אפשר לאשר בעמוד הניהול ב־Leenk.$wa$),
  ('admin_content_report', $wa$התקבל דיווח חדש על {{1}}, סיבה: {{2}}. הטיפול בעמוד הניהול ב־Leenk.$wa$)
) as v (key, body)
where t.key = v.key;

update public.whatsapp_templates t
set content_sid = v.content_sid, updated_at = now()
from (values
  ('tutor_cancel_admin', 'HX56692a82fb0243dae9939baf87df9966'),
  ('tutor_approved', 'HXc52dfdd4d97d31ae3c2ec55c9751c058'),
  ('tutor_rejected', 'HX5d3b2366f16b38fc902437e8e834d458'),
  ('family_tutor_account_deleted', 'HX9efb25f3d259696afe2dc2f04b414011'),
  ('lesson_reminder', 'HX95e856a920d120601d118f6258f38ae9'),
  ('new_tutor_alert', 'HX5c7da30effa46fe3a65e2a0981064c68'),
  ('tutor_weekly_digest', 'HX599da19484cf65e3e00eed1c109debda'),
  ('admin_new_tutor', 'HXec393e2684dbb499c75829af60430180'),
  ('admin_content_report', 'HX2a6c7a873c3cac1cad3e6dd7f321ba9c')
) as v (key, content_sid)
where t.key = v.key;
