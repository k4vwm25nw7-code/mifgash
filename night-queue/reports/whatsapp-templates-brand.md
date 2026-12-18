# WhatsApp templates that still name Leenk, Mifgash, or מפגש

Report only. No template was resubmitted, edited, or deleted in Meta or Twilio, and no template text in the database was changed.

The current body of every template is the `body` field in `supabase/whatsapp-templates.json`. The sender uses that file for the catalog and reads only `key` and `content_sid` from `whatsapp_templates`. The same current text is the last write for that key in the migration named in the table. Older migrations still contain earlier sentences (some with מפגש); those rows were overwritten by the migration listed here, so they are not the current body.

None of the current bodies contain `Mifgash` or `מפגש`. Fourteen bodies contain `Leenk`. Six other templates have `mifgash` only in the Twilio template name; their bodies do not contain Leenk, Mifgash, or מפגש, so there is no sentence to rewrite.

`Comen` below is the same sentence with each `Leenk` replaced by `Comen`. Placeholders (`{{1}}` and so on) are unchanged.

The repo does not record live Meta approval status. `content_sid` values are stored, and `.github/workflows/whatsapp-template-watch.yml` can ask Twilio about one reminder SID at run time, but nothing in the repo stores the result. This report does not guess a status.

## Bodies that say Leenk

| Template name | Brand word | Sentence with Comen | File |
| --- | --- | --- | --- |
| `leenk_tutor_booking_confirmed_v2` | Leenk | נקבע ביומן שלך ב־Comen שיעור {{1}} בתאריך {{2}} בשעה {{3}}. את פרטי השיעור אפשר לראות בלוח הניהול. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0083_whatsapp_templates_resubmit.sql`, key `tutor_booking_confirmed`) |
| `leenk_tutor_cancel_admin` | Leenk | השיעור בתאריך {{1}} בשעה {{2}} בוטל על ידי הנהלת Comen. השעה פנויה שוב ביומן. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0076_leenk_whatsapp_templates.sql`, key `tutor_cancel_admin`) |
| `leenk_tutor_approved` | Leenk | הפרופיל שלך ב־Comen אושר. {{1}} הפרטים זמינים באפליקציה. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0076_leenk_whatsapp_templates.sql`, key `tutor_approved`) |
| `leenk_tutor_rejected` | Leenk | הפרופיל שלך ב־Comen לא אושר כרגע. {{1}} אפשר לערוך את הפרופיל ולשלוח אותו שוב לבדיקה. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0076_leenk_whatsapp_templates.sql`, key `tutor_rejected`) |
| `leenk_family_confirmed_v2` | Leenk | השיעור עם {{1}} שנקבע {{2}} אושר. המועד הוא {{3}} בשעה {{4}}. את כל פרטי השיעור אפשר לראות בעמוד השיעורים שלי ב־Comen. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0083_whatsapp_templates_resubmit.sql`, key `family_confirmed`) |
| `leenk_family_auto_declined_v2` | Leenk | הבקשה לשיעור {{1}} עם {{2}} נסגרה כי לא התקבלה תשובה בזמן. המועד היה {{3}} בשעה {{4}}. אפשר לבחור מועד אחר ב־Comen. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0083_whatsapp_templates_resubmit.sql`, key `family_auto_declined`) |
| `leenk_family_tutor_rescheduled_v2` | Leenk | השיעור עם {{1}} שנקבע {{2}} הועבר למועד חדש: {{3}} בשעה {{4}}. את כל פרטי השיעור אפשר לראות בעמוד השיעורים שלי ב־Comen. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0083_whatsapp_templates_resubmit.sql`, key `family_tutor_rescheduled`) |
| `leenk_family_tutor_account_deleted` | Leenk | השיעור עם {{1}} {{2}} בוטל כי החשבון של בעל המקצוע נמחק. המועד היה {{3}} בשעה {{4}}. אפשר לחפש בעל מקצוע אחר ב־Comen. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0076_leenk_whatsapp_templates.sql`, key `family_tutor_account_deleted`) |
| `leenk_lesson_reminder_v2` | Leenk | תזכורת מ־Comen לשיעור הקרוב: {{1}} יש שיעור עם {{2}} {{3}} בתאריך {{4}} בשעות {{5}}. את הפרטים המלאים של השיעור אפשר לראות באפליקציה, ושם אפשר גם לעדכן את המועד. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0076_leenk_whatsapp_templates.sql`, key `lesson_reminder`) |
| `leenk_new_tutor_alert` | Leenk | פרופיל חדש שמתאים לסינון ששמרת: {{1}}. {{2}} אפשר לבטל את ההתראה ב־Comen. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0076_leenk_whatsapp_templates.sql`, key `new_tutor_alert`) |
| `leenk_tutor_weekly_digest` | Leenk | שלום {{1}}, הסיכום השבועי שלך ב־Comen מוכן. מספר השיעורים בשבוע הקרוב: {{2}}. את השיעורים והשעות הפנויות אפשר לראות כאן: {{3}} אפשר לכבות את הסיכום השבועי בפרופיל. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0076_leenk_whatsapp_templates.sql`, key `tutor_weekly_digest`) |
| `leenk_tutor_weekly_digest_v3` | Leenk | שלום {{1}}, הסיכום השבועי שלך ב־Comen מוכן. בשבוע שעבר: {{2}}, עם הכנסה של {{3}} שקלים. בשבוע הקרוב: {{4}}, עם צפי הכנסה של {{5}} שקלים. {{6}} את הסיכום המלא, עם השיעורים והשעות הפנויות, אפשר לראות כאן: {{7}} אפשר לכבות את הסיכום השבועי בפרופיל. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0083_whatsapp_templates_resubmit.sql`, key `tutor_weekly_digest_v2`) |
| `leenk_admin_new_tutor` | Leenk | פרופיל בעל מקצוע חדש ממתין לאישור: {{1}}. אפשר לאשר בעמוד הניהול ב־Comen. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0076_leenk_whatsapp_templates.sql`, key `admin_new_tutor`) |
| `leenk_admin_content_report` | Leenk | התקבל דיווח חדש על {{1}}, סיבה: {{2}}. הטיפול בעמוד הניהול ב־Comen. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0076_leenk_whatsapp_templates.sql`, key `admin_content_report`) |

## Names that say mifgash, bodies that do not

These Twilio names still start with `mifgash_`. The body has no Leenk, Mifgash, or מפגש, so the sentence is unchanged. The brand word is the name prefix only.

| Template name | Brand word | Body (unchanged) | File |
| --- | --- | --- | --- |
| `mifgash_tutor_booking_pending` | mifgash (name only) | התקבלה בקשה לשיעור {{1}} בתאריך {{2}} בשעה {{3}}. יש לאשר או לדחות בלוח הניהול. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0067_whatsapp_notices.sql`, key `tutor_booking_pending`) |
| `mifgash_tutor_cancel_student` | mifgash (name only) | השיעור {{1}} בתאריך {{2}} בשעה {{3}} בוטל. השעה פנויה שוב ביומן. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0067_whatsapp_notices.sql`, key `tutor_cancel_student`) |
| `mifgash_tutor_cancel_account_deleted` | mifgash (name only) | השיעור בתאריך {{1}} בשעה {{2}} בוטל, כי החשבון שהזמין אותו נמחק. השעה פנויה שוב ביומן. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0067_whatsapp_notices.sql`, key `tutor_cancel_account_deleted`) |
| `mifgash_family_declined` | mifgash (name only) | הבקשה לשיעור עם {{1}} {{2}} לא אושרה. המועד היה {{3}} בשעה {{4}}. אפשר לנסות מועד אחר. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0067_whatsapp_notices.sql`, key `family_declined`) |
| `mifgash_family_tutor_cancelled` | mifgash (name only) | השיעור עם {{1}} {{2}} בוטל. המועד היה {{3}} בשעה {{4}}. אפשר לנסות מועד אחר. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0067_whatsapp_notices.sql`, key `family_tutor_cancelled`) |
| `mifgash_tutor_pending_nudge` | mifgash (name only) | יש לך בקשה שמחכה לאישור {{1}}, בתאריך {{2}} בשעה {{3}}. יש לאשר או לדחות בלוח הניהול. | `supabase/whatsapp-templates.json` (last SQL write: `supabase/migrations/0071_pro_automations.sql`, key `tutor_pending_nudge`) |

## Not a template body

`supabase/functions/send-tutor-notices/whatsapp.ts` fills variable `{{1}}` of `tutor_approved`, when the profile is not listable yet, with `הוא יופיע בחיפוש אחרי שיוגדרו שעות פעילות וסוג מפגש.` That string is not stored as a template body. `מפגש` there is the word for a session, not the product name. The registered body is the `leenk_tutor_approved` row above.

Sample values for `leenk_tutor_weekly_digest` and `leenk_tutor_weekly_digest_v3` use the host `https://mifgash-il.pages.dev/weekly-summary`. That host is not part of the template body.
