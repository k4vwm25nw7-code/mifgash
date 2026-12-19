# WhatsApp templates: Comen resubmission status

Status checked 2026-12-19 10:05 UTC (Israel 12:05) with `node scripts/twilio-create-templates.ts --status`.

The 14 templates whose body said `Leenk` (see `whatsapp-templates-brand.md`) were created in Twilio under new `comen_*` names, with each `Leenk` replaced by `Comen` and every placeholder (`{{1}}` and so on) unchanged and in the same order. Each was submitted to Meta as a UTILITY template. The old `leenk_*` templates were not edited or deleted, so they stay approved.

Eight of the new names were already created and submitted on 2026-12-18; they have been pending since then. The other six were created and submitted on 2026-12-19. No template was approved or rejected while the lane ran (polled every 5 minutes for 40 minutes).

## Database

No `public.whatsapp_templates` row was changed and no migration was added: no new SID is approved yet. Every row still sends the approved `leenk_*` SID it had before. In `supabase/whatsapp-templates.json` each of the 14 entries now has the new `comen_*` name, body and SID, plus a `live` entry with the approved template the database still sends. If a row is missing, `send-tutor-notices` falls back to that `live` SID, never the pending one.

`scripts/twilio-create-templates.ts` no longer writes the database. It submits only templates that were never submitted, and it prints each template's Meta status.

## The 14 templates

| Key | New name | New Content SID | Meta status | Database row |
| --- | --- | --- | --- | --- |
| `tutor_booking_confirmed` | `comen_tutor_booking_confirmed` | `HX536be285b872e312650ce2bec1063b02` | pending | Waiting for approval: stays on `leenk_tutor_booking_confirmed_v2` (`HX03394e9a1280e8e4325f92c5767ab0f6`) |
| `tutor_cancel_admin` | `comen_tutor_cancel_admin` | `HX460eaa3ef597bf821e9a42c124e90de1` | pending | Waiting for approval: stays on `leenk_tutor_cancel_admin` (`HX56692a82fb0243dae9939baf87df9966`) |
| `tutor_approved` | `comen_tutor_approved` | `HX52b7a95e8311f3aa56cdc0be7333c572` | pending | Waiting for approval: stays on `leenk_tutor_approved` (`HXc52dfdd4d97d31ae3c2ec55c9751c058`) |
| `tutor_rejected` | `comen_tutor_rejected` | `HXde775584041d0444a6022aa9585b1292` | pending | Waiting for approval: stays on `leenk_tutor_rejected` (`HX5d3b2366f16b38fc902437e8e834d458`) |
| `family_confirmed` | `comen_family_confirmed` | `HX7e34e0ec7d3ccef7d780a738708126e9` | pending | Waiting for approval: stays on `leenk_family_confirmed_v2` (`HXeffb8b2146d154ede29eeb039ab8b272`) |
| `family_auto_declined` | `comen_family_auto_declined` | `HXf3fb8025d28d4fe52406a7985dd11c96` | pending | Waiting for approval: stays on `leenk_family_auto_declined_v2` (`HXcd1e5fe2a1fe35f7dc5a231ce57fc3f1`) |
| `family_tutor_rescheduled` | `comen_family_tutor_rescheduled` | `HX73b5663e48842cf3c68b817a45daa230` | pending | Waiting for approval: stays on `leenk_family_tutor_rescheduled_v2` (`HX2666573a9d8baa7614e97151667190fb`) |
| `family_tutor_account_deleted` | `comen_family_tutor_account_deleted` | `HX693e47afa2541bc5e86f14e42bea8726` | pending | Waiting for approval: stays on `leenk_family_tutor_account_deleted` (`HX9efb25f3d259696afe2dc2f04b414011`) |
| `lesson_reminder` | `comen_lesson_reminder` | `HX04ebdbf141899d7d4ca5e3f1b1efa7b6` | pending | Waiting for approval: stays on `leenk_lesson_reminder_v2` (`HX95e856a920d120601d118f6258f38ae9`) |
| `new_tutor_alert` | `comen_new_tutor_alert` | `HX0476c51d1743e333e271329b41798122` | pending | Waiting for approval: stays on `leenk_new_tutor_alert` (`HX5c7da30effa46fe3a65e2a0981064c68`) |
| `tutor_weekly_digest` | `comen_tutor_weekly_digest` | `HX43a136b00cefe117748f770595fb8221` | pending | Waiting for approval: stays on `leenk_tutor_weekly_digest` (`HX599da19484cf65e3e00eed1c109debda`) |
| `tutor_weekly_digest_v2` | `comen_tutor_weekly_digest_v2` | `HXa7e603dfb5383f47bcb795746b7d9d0d` | pending | Waiting for approval: stays on `leenk_tutor_weekly_digest_v3` (`HX03b09e000f03176fce65794365791158`) |
| `admin_new_tutor` | `comen_admin_new_tutor` | `HX94d1bbf6c9b4bcccbe9c91bac6629b8b` | pending | Waiting for approval: stays on `leenk_admin_new_tutor` (`HXec393e2684dbb499c75829af60430180`) |
| `admin_content_report` | `comen_admin_content_report` | `HX1d681e98b2d8cd572430ab516fbb4a17` | pending | Waiting for approval: stays on `leenk_admin_content_report` (`HX2a6c7a873c3cac1cad3e6dd7f321ba9c`) |

## When Meta approves a template

1. Run `node scripts/twilio-create-templates.ts --status` and use only rows whose status is `approved`.
2. Add a new migration that sets `body` and `content_sid` for those keys in `public.whatsapp_templates` (the same pattern as `0083_whatsapp_templates_resubmit.sql`), then run `npm run db:apply`.
3. Remove those keys' `live` entries from `supabase/whatsapp-templates.json`. The unit test `keeps the catalog aligned with the migration` checks that the migrations match the catalog body, or the `live` body while one is still listed.
4. If Meta rejects one, add a new `comen_*_v2` name with a reworded body and keep the `live` entry.

## Templates left alone

These 6 `mifgash_*` templates have no brand word in the body. They were not resubmitted and their rows were not changed:

- `mifgash_tutor_booking_pending` (`HXf9e7d64924eec374bbcbd769678a2066`): approved
- `mifgash_tutor_cancel_student` (`HXafc0fa1d2687e320c52551323afab6f5`): approved
- `mifgash_tutor_cancel_account_deleted` (`HX7d923f740c20f216ad9ba1ac01a5f499`): approved
- `mifgash_family_declined` (`HXce092e6cc2ae54dc7370ab0d5a9c2d15`): approved
- `mifgash_family_tutor_cancelled` (`HX55af829c4752d249ab60b304d2c8d568`): approved
- `mifgash_tutor_pending_nudge` (`HX391c48475a9a574dfb92c3a1738841ef`): pending

`mifgash_tutor_pending_nudge` is still `pending` at Meta, but migration 0083 already set its database row to that SID. This was already the case before this lane and the lane did not change it. Until Meta approves it, the pending-request nudge falls back to email.
