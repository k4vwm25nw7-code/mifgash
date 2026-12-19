// Supabase Edge Function (Deno): emails a tutor when a lesson was cancelled
// (outbox tutor_cancel_emails, filled by delete_my_account or
// set_booking_status). Scheduled every 10 minutes (migration 0024). It does
// nothing unless NOTICE_EMAIL_ENABLED is 'true' and the x-cron-secret header
// equals CRON_SECRET. User notices (pros and students) go to WhatsApp when
// NOTIFY_WHATSAPP_ENABLED is 'true', the login has a verified phone and
// profiles.whatsapp_opt_in, and a Content SID is stored. Otherwise the notice is
// emailed when the login has a deliverable address, and kept in the app when it
// does not. Admin notices (new pros, reports) go to every admin login the same
// way (role admin or profiles.is_admin) and by email to CONTACT_TO; contact
// form mail goes to CONTACT_TO only.
// Sends through Gmail SMTP on port 465 (implicit TLS;
// Edge blocks 25 and 587) with SMTP_USER / SMTP_PASS. Twilio credentials are
// TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET and
// TWILIO_MESSAGING_SERVICE_SID.
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

import { cronSecretMatches } from '../cronSecret.ts';
import { contactBody, contactBodyHtml, contactSubject, type ContactCategory } from '../contact/contact.ts';
import { adminNoticeAction, adminNoticeRecipients, buildAdminNewTutorEmail } from './adminNotice.ts';
import { buildContentReportEmail, REPORT_REASON_LABELS, REPORT_TARGET_LABELS } from './reportNotice.ts';
import {
  buildCancelEmail,
  buildFamilyBookingEmail,
  buildLessonReminderEmail,
  buildNewBookingEmail,
  buildNewTutorAlertEmail,
  alertDelivery,
  applyClaimResult,
  approvalEmailAction,
  buildTutorApprovedEmail,
  buildTutorRejectedEmail,
  formatLessonLocationForEmail,
  type CancelReason,
  type FamilyBookingKind,
  deliverable,
  deliverToEach,
  familyRecipientIds,
  PUBLIC_APP_BASE,
} from './notices.ts';
import {
  addDays,
  buildPendingNudgeEmail,
  buildWeeklyDigestEmail,
  zonedToUtc,
  type DigestBooking,
  type DigestEntry,
  type DigestMark,
  type DigestRule,
  type DigestSeries,
  type DigestTimeOff,
  weeklyDigestCandidate,
} from './proAutomations.ts';
import { STALE_OUTBOX_TABLES, staleClaimCutoffIso } from './staleClaims.ts';
import { digestWhatsAppKey, inAppNoticeFields, whatsappVariables, type WhatsAppTemplateKey, type NoticeFacts } from './whatsapp.ts';
import { deliverNotice, twilioConfigFrom, type NoticeRecipient } from './whatsappSend.ts';
import catalog from '../../whatsapp-templates.json' with { type: 'json' };

const UNSUBSCRIBE_BASE =
  'https://splafkvueovbfavyllfd.supabase.co/functions/v1/unsubscribe-tutor-alert';

const MAX_ATTEMPTS = 8;

type NoticeDb = ReturnType<typeof createClient>;

async function releaseStaleClaims(db: NoticeDb) {
  const cutoff = staleClaimCutoffIso(Date.now());
  for (const { table, keys } of STALE_OUTBOX_TABLES) {
    const selectCols = [...keys, 'claimed_at', 'attempts'].join(', ');
    const { data, error } = await db
      .from(table)
      .select(selectCols)
      .is('sent_at', null)
      .lt('claimed_at', cutoff)
      .lt('attempts', MAX_ATTEMPTS);
    if (error) {
      console.error('send-tutor-notices: stale claim select failed');
      continue;
    }
    for (const row of data ?? []) {
      // deno-lint-ignore no-explicit-any
      const r = row as any;
      let q = db.from(table).update({ claimed_at: null, attempts: r.attempts + 1 });
      for (const key of keys) {
        q = q.eq(key, r[key]);
      }
      const { error: releaseError } = await q.eq('claimed_at', r.claimed_at);
      if (releaseError) console.error('send-tutor-notices: stale claim release failed');
    }
  }
}

async function tutorIsListable(db: NoticeDb, tutorId: string): Promise<boolean | null> {
  const types = await db.from('lesson_types').select('id', { count: 'exact', head: true }).eq('tutor_id', tutorId);
  const hours = await db
    .from('availability_rules')
    .select('tutor_id', { count: 'exact', head: true })
    .eq('tutor_id', tutorId);
  if (types.error || hours.error) return null;
  return (types.count ?? 0) > 0 && (hours.count ?? 0) > 0;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!(await cronSecretMatches(req.headers.get('x-cron-secret'), secret))) return new Response(null, { status: 403 });
  if (Deno.env.get('NOTICE_EMAIL_ENABLED') !== 'true') return new Response(null, { status: 204 });
  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASS');
  if (!user || !pass) return new Response('smtp not configured', { status: 500 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  await releaseStaleClaims(db);

  const channel = 'email';
  const failedQueues: string[] = [];

  // Claim before sending: overlapping runs never send the same notice twice.
  // A failed send or auth lookup releases the claim, so the next run retries that row.
  const { data: claimed, error: claimError } = await db
    .from('tutor_cancel_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('booking_id, attempts');
  const claimedRows = applyClaimResult(claimError, claimed, failedQueues, 'tutor_cancel_emails');

  let sent = 0;
  let transport: ReturnType<typeof nodemailer.createTransport> | null = null;

  const waFlag = Deno.env.get('NOTIFY_WHATSAPP_ENABLED') === 'true';
  const twilio = twilioConfigFrom({
    accountSid: Deno.env.get('TWILIO_ACCOUNT_SID'),
    apiKeySid: Deno.env.get('TWILIO_API_KEY_SID'),
    apiKeySecret: Deno.env.get('TWILIO_API_KEY_SECRET'),
    messagingServiceSid: Deno.env.get('TWILIO_MESSAGING_SERVICE_SID'),
  });
  if (waFlag && !twilio) console.warn('send-tutor-notices: WhatsApp secrets missing, using email');
  const templateSids = new Map<string, string>();
  if (waFlag && twilio) {
    const { data: templateRows, error: templateError } = await db.from('whatsapp_templates').select('key, content_sid');
    if (templateError) console.warn('send-tutor-notices: WhatsApp template table unavailable, using email');
    else {
      for (const row of templateRows ?? []) {
        // deno-lint-ignore no-explicit-any
        const template = row as any;
        if (typeof template.key === 'string' && typeof template.content_sid === 'string' && template.content_sid) {
          templateSids.set(template.key, template.content_sid);
        }
      }
    }
  }
  if (waFlag) {
    for (const template of catalog.templates) {
      // A template still in Meta review falls back to the approved one it replaces.
      const sid = template.live?.content_sid ?? template.content_sid;
      if (sid && !templateSids.has(template.key)) templateSids.set(template.key, sid);
    }
  }
  const optInCache = new Map<string, boolean>();
  const templateWarned = new Set<string>();

  function asRecipient(
    account: { id: string; email?: string | null; phone?: string | null; phone_confirmed_at?: string | null } | null | undefined,
  ): NoticeRecipient | null {
    if (!account) return null;
    return {
      id: account.id,
      email: account.email ?? null,
      phone: account.phone ?? null,
      phone_confirmed_at: account.phone_confirmed_at ?? null,
    };
  }

  async function deliverTo(
    person: NoticeRecipient | null,
    mail: { subject: string; text: string; html: string; headers?: Record<string, string> },
    templateKey: WhatsAppTemplateKey,
    facts: NoticeFacts,
  ): Promise<'sent' | 'skip' | 'fail'> {
    let optedIn = false;
    if (person) {
      const cached = optInCache.get(person.id);
      if (cached !== undefined) optedIn = cached;
      else {
        const { data, error } = await db.from('profiles').select('whatsapp_opt_in').eq('id', person.id).maybeSingle();
        // deno-lint-ignore no-explicit-any
        optedIn = !error && (data as any)?.whatsapp_opt_in === true;
        optInCache.set(person.id, optedIn);
      }
    }
    return deliverNotice({
      flagOn: waFlag,
      twilio,
      contentSid: templateSids.get(templateKey) ?? null,
      user: person,
      optedIn,
      templateKey,
      variables: whatsappVariables(templateKey, facts),
      email: person?.email,
      sendInApp: async () => {
        if (!person) throw new Error('no recipient');
        const fields = inAppNoticeFields(mail.subject, mail.text);
        const { error } = await db.from('in_app_notices').insert({
          user_id: person.id,
          kind: templateKey,
          title: fields.title,
          body: fields.body,
        });
        if (error) throw error;
      },
      warn: (message) => {
        if (templateWarned.has(message)) return;
        templateWarned.add(message);
        console.warn(message);
      },
      sendEmail: async () => {
        if (!transport) {
          transport = nodemailer.createTransport({
            host: 'smtp.gmail.com',
            port: 465,
            secure: true,
            auth: { user, pass },
          });
        }
        await transport.sendMail({
          from: `Comen <${user}>`,
          to: person?.email ?? '',
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          ...(mail.headers ? { headers: mail.headers } : {}),
        });
      },
    });
  }

  async function settle(
    outcome: 'sent' | 'skip' | 'fail',
    markDone: () => PromiseLike<unknown>,
    releaseClaim: () => PromiseLike<unknown>,
  ): Promise<void> {
    if (outcome === 'fail') {
      await releaseClaim();
      return;
    }
    if (outcome === 'sent') sent++;
    await markDone();
  }

  if (claimedRows.length > 0) {
    const { data: bookings, error: bookingError } = await db
      .from('bookings')
      .select('id, tutor_id, starts_at, cancel_reason, student_name, tutors(display_name), lesson_types(name)')
      .in('id', claimedRows.map((c) => c.booking_id));
    if (bookingError) {
      for (const c of claimedRows) {
        await db
          .from('tutor_cancel_emails')
          .update({ claimed_at: null, attempts: c.attempts + 1 })
          .eq('booking_id', c.booking_id)
          .eq('channel', channel);
      }
      failedQueues.push('tutor_cancel_emails');
    } else {

    transport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user, pass },
    });

    const cancelById = new Map((bookings ?? []).map((b) => [b.id, b]));

    for (const row of claimedRows) {
      const markDone = () =>
        db
          .from('tutor_cancel_emails')
          .update({ sent_at: new Date().toISOString() })
          .eq('booking_id', row.booking_id)
          .eq('channel', channel);
      const releaseClaim = () =>
        db
          .from('tutor_cancel_emails')
          .update({ claimed_at: null, attempts: row.attempts + 1 })
          .eq('booking_id', row.booking_id)
          .eq('channel', channel);

      const b = cancelById.get(row.booking_id);
      if (!b || !b.tutor_id) {
        await markDone();
        continue;
      }
      const reason = b.cancel_reason as CancelReason | null;
      if (
        reason !== 'student_account_deleted' &&
        reason !== 'student_cancelled' &&
        reason !== 'tutor_cancelled'
      ) {
        await markDone();
        continue;
      }
      const { data: tutorUser, error: tutorUserError } = await db.auth.admin.getUserById(b.tutor_id);
      if (tutorUserError) {
        await releaseClaim();
        continue;
      }
      const { subject, text, html } = buildCancelEmail({
        // deno-lint-ignore no-explicit-any
        tutorName: (b.tutors as any)?.display_name ?? '',
        startsAt: b.starts_at,
        // deno-lint-ignore no-explicit-any
        lessonName: (b.lesson_types as any)?.name ?? '',
        cancelReason: reason,
        studentName: reason === 'student_cancelled' ? (b.student_name ?? '') : '',
        dashboardUrl: reason === 'tutor_cancelled' ? `${PUBLIC_APP_BASE}/dashboard` : '',
      });
      const templateKey: WhatsAppTemplateKey =
        reason === 'tutor_cancelled'
          ? 'tutor_cancel_admin'
          : reason === 'student_account_deleted'
            ? 'tutor_cancel_account_deleted'
            : 'tutor_cancel_student';
      const outcome = await deliverTo(asRecipient(tutorUser?.user), { subject, text, html }, templateKey, {
        studentName: reason === 'student_cancelled' ? (b.student_name ?? '') : '',
        startsAt: b.starts_at,
      });
      await settle(outcome, markDone, releaseClaim);
      if (outcome === 'fail') continue;
    }
    }
  }
  const { data: alertClaimed, error: alertClaimError } = await db
    .from('tutor_alert_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('alert_id, tutor_id, attempts');
  const alertRows = applyClaimResult(alertClaimError, alertClaimed, failedQueues, 'tutor_alert_emails');

  for (const row of alertRows) {
    if (!transport) {
      transport = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
      });
    }
    const markDone = () =>
      db
        .from('tutor_alert_emails')
        .update({ sent_at: new Date().toISOString() })
        .eq('alert_id', row.alert_id)
        .eq('tutor_id', row.tutor_id)
        .eq('channel', channel);
    const releaseClaim = () =>
      db
        .from('tutor_alert_emails')
        .update({ claimed_at: null, attempts: row.attempts + 1 })
        .eq('alert_id', row.alert_id)
        .eq('tutor_id', row.tutor_id)
        .eq('channel', channel);
    const { data: alert, error: alertError } = await db
      .from('tutor_alerts')
      .select('user_id, unsubscribe_token, active')
      .eq('id', row.alert_id)
      .maybeSingle();
    if (alertError) {
      await releaseClaim();
      continue;
    }
    if (!alert || !alert.active) {
      await markDone();
      continue;
    }
    const { data: tutorUser, error: tutorUserError } = await db.auth.admin.getUserById(alert.user_id);
    if (tutorUserError) {
      await releaseClaim();
      continue;
    }
    const alertRecipient = asRecipient(tutorUser?.user);
    const { data: tutor } = await db
      .from('tutors')
      .select('display_name, subjects, price_ils, gender, status, is_test')
      .eq('id', row.tutor_id)
      .maybeSingle();
    if (!tutor) {
      await releaseClaim();
      continue;
    }
    const delivery = alertDelivery(tutor.status, await tutorIsListable(db, row.tutor_id), tutor.is_test === true);
    if (delivery === 'drop') {
      await markDone();
      continue;
    }
    if (delivery === 'hold') {
      await db
        .from('tutor_alert_emails')
        .update({ claimed_at: null })
        .eq('alert_id', row.alert_id)
        .eq('tutor_id', row.tutor_id)
        .eq('channel', channel)
        .eq('attempts', row.attempts)
        .is('sent_at', null);
      continue;
    }
    const unsubscribeUrl = `${UNSUBSCRIBE_BASE}?token=${encodeURIComponent(alert.unsubscribe_token)}`;
    const { subject, text, html } = buildNewTutorAlertEmail({
      tutorName: tutor.display_name ?? '',
      tutorId: row.tutor_id,
      subjects: tutor.subjects ?? [],
      priceIls: tutor.price_ils ?? 0,
      gender: tutor.gender,
      unsubscribeUrl,
    });
    const outcome = await deliverTo(
      alertRecipient,
      {
        subject,
        text,
        html,
        headers: {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      },
      'new_tutor_alert',
      {
        tutorName: tutor.display_name ?? '',
        subjects: tutor.subjects ?? [],
        priceIls: tutor.price_ils ?? 0,
      },
    );
    await settle(outcome, markDone, releaseClaim);
    if (outcome === 'fail') continue;
  }

  const dashboardUrl = `${PUBLIC_APP_BASE}/dashboard`;
  const nowIso = new Date().toISOString();

  const { data: bookingClaimed, error: bookingClaimError } = await db
    .from('tutor_booking_emails')
    .update({ claimed_at: nowIso })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('booking_id, attempts');
  const bookingEmailRows = applyClaimResult(bookingClaimError, bookingClaimed, failedQueues, 'tutor_booking_emails');

  if (bookingEmailRows.length > 0) {
    const { data: bookingRows, error: bookingRowsError } = await db
      .from('bookings')
      .select('id, status, tutor_id, starts_at, student_name, tutors(display_name), lesson_types(name)')
      .in('id', bookingEmailRows.map((c) => c.booking_id));
    if (bookingRowsError) {
      for (const c of bookingEmailRows) {
        await db
          .from('tutor_booking_emails')
          .update({ claimed_at: null, attempts: c.attempts + 1 })
          .eq('booking_id', c.booking_id)
          .eq('channel', channel);
      }
      failedQueues.push('tutor_booking_emails');
    } else {
    const byId = new Map((bookingRows ?? []).map((b) => [b.id, b]));

    for (const row of bookingEmailRows) {
      const markDone = () =>
        db
          .from('tutor_booking_emails')
          .update({ sent_at: new Date().toISOString() })
          .eq('booking_id', row.booking_id)
          .eq('channel', channel);

      const b = byId.get(row.booking_id);
      if (!b || !b.tutor_id) {
        await markDone();
        continue;
      }
      if (b.status !== 'pending' && b.status !== 'confirmed') {
        await markDone();
        continue;
      }
      if (b.starts_at <= nowIso) {
        await markDone();
        continue;
      }
      const { data: tutorUser, error: tutorUserError } = await db.auth.admin.getUserById(b.tutor_id);
      if (tutorUserError) {
        await db
          .from('tutor_booking_emails')
          .update({ claimed_at: null, attempts: row.attempts + 1 })
          .eq('booking_id', row.booking_id)
          .eq('channel', channel);
        continue;
      }
      const confirmed = b.status === 'confirmed';
      const { subject, text, html } = buildNewBookingEmail({
        // deno-lint-ignore no-explicit-any
        tutorName: (b.tutors as any)?.display_name ?? '',
        startsAt: b.starts_at,
        // deno-lint-ignore no-explicit-any
        lessonName: (b.lesson_types as any)?.name ?? '',
        studentName: b.student_name ?? '',
        confirmed,
        dashboardUrl,
      });
      const outcome = await deliverTo(
        asRecipient(tutorUser?.user),
        { subject, text, html },
        confirmed ? 'tutor_booking_confirmed' : 'tutor_booking_pending',
        { studentName: b.student_name ?? '', startsAt: b.starts_at },
      );
      const releaseBooking = () =>
        db
          .from('tutor_booking_emails')
          .update({ claimed_at: null, attempts: row.attempts + 1 })
          .eq('booking_id', row.booking_id)
          .eq('channel', channel);
      await settle(outcome, markDone, releaseBooking);
      if (outcome === 'fail') continue;
    }
    }
  }

  const { data: approvalClaimed, error: approvalClaimError } = await db
    .from('tutor_approval_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('tutor_id, attempts');
  const approvalRows = applyClaimResult(approvalClaimError, approvalClaimed, failedQueues, 'tutor_approval_emails');

  for (const row of approvalRows) {
    if (!transport) {
      transport = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
      });
    }
    const markDone = () =>
      db
        .from('tutor_approval_emails')
        .update({ sent_at: new Date().toISOString() })
        .eq('tutor_id', row.tutor_id)
        .eq('channel', channel);
    const releaseClaim = () =>
      db
        .from('tutor_approval_emails')
        .update({ claimed_at: null, attempts: row.attempts + 1 })
        .eq('tutor_id', row.tutor_id)
        .eq('channel', channel);
    const { data: tutorUser, error: tutorUserError } = await db.auth.admin.getUserById(row.tutor_id);
    if (tutorUserError) {
      await releaseClaim();
      continue;
    }
    const approvalRecipient = asRecipient(tutorUser?.user);
    const { data: tutor } = await db
      .from('tutors')
      .select('display_name, status')
      .eq('id', row.tutor_id)
      .maybeSingle();
    if (!tutor || approvalEmailAction(tutor.status) === 'skip') {
      await markDone();
      continue;
    }
    const listed = (await tutorIsListable(db, row.tutor_id)) === true;
    const { subject, text, html } = buildTutorApprovedEmail({
      tutorName: tutor.display_name ?? '',
      listed,
    });
    const outcome = await deliverTo(approvalRecipient, { subject, text, html }, 'tutor_approved', { listed });
    await settle(outcome, markDone, releaseClaim);
    if (outcome === 'fail') continue;
  }

  const { data: rejectionClaimed, error: rejectionClaimError } = await db
    .from('tutor_rejection_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('tutor_id, attempts');
  const rejectionRows = applyClaimResult(rejectionClaimError, rejectionClaimed, failedQueues, 'tutor_rejection_emails');

  for (const row of rejectionRows) {
    if (!transport) {
      transport = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
      });
    }
    const markDone = () =>
      db
        .from('tutor_rejection_emails')
        .update({ sent_at: new Date().toISOString() })
        .eq('tutor_id', row.tutor_id)
        .eq('channel', channel);
    const releaseClaim = () =>
      db
        .from('tutor_rejection_emails')
        .update({ claimed_at: null, attempts: row.attempts + 1 })
        .eq('tutor_id', row.tutor_id)
        .eq('channel', channel);
    const { data: tutor } = await db
      .from('tutors')
      .select('display_name, status')
      .eq('id', row.tutor_id)
      .maybeSingle();
    if (!tutor || tutor.status !== 'rejected') {
      await markDone();
      continue;
    }
    const { data: tutorUser, error: tutorUserError } = await db.auth.admin.getUserById(row.tutor_id);
    if (tutorUserError) {
      await releaseClaim();
      continue;
    }
    const { data: reasonRow } = await db
      .from('tutor_rejection_reasons')
      .select('reason')
      .eq('tutor_id', row.tutor_id)
      .maybeSingle();
    const { subject, text, html } = buildTutorRejectedEmail({
      tutorName: tutor.display_name ?? '',
      reason: reasonRow?.reason ?? null,
    });
    const outcome = await deliverTo(asRecipient(tutorUser?.user), { subject, text, html }, 'tutor_rejected', {
      reason: reasonRow?.reason ?? null,
    });
    await settle(outcome, markDone, releaseClaim);
    if (outcome === 'fail') continue;
  }

  const contactTo = Deno.env.get('CONTACT_TO') ?? '';
  // Admin logins by the is_admin() rule (role admin or the flag), each reached
  // like any other notice: WhatsApp, email, or in the app. null: lookup failed.
  let adminList: NoticeRecipient[] | null | undefined;
  async function loadAdmins(): Promise<NoticeRecipient[] | null> {
    if (adminList !== undefined) return adminList;
    const { data: rows, error } = await db.from('profiles').select('id').or('role.eq.admin,is_admin.is.true');
    if (error) {
      adminList = null;
      return null;
    }
    const people: NoticeRecipient[] = [];
    for (const row of rows ?? []) {
      const { data: account, error: accountError } = await db.auth.admin.getUserById(row.id);
      if (accountError) {
        adminList = null;
        return null;
      }
      const person = asRecipient(account?.user);
      if (person) people.push(person);
    }
    adminList = adminNoticeRecipients(people, contactTo);
    return adminList;
  }

  // Admin logins first, then the operator mail, so a retry after a failed
  // operator mail skips the admins already done (delivered_to).
  async function deliverAdminNotice(
    done: readonly string[],
    admins: readonly NoticeRecipient[],
    mail: { subject: string; text: string; html: string },
    templateKey: WhatsAppTemplateKey,
    facts: NoticeFacts,
  ): Promise<{ ok: boolean; done: string[]; anySent: boolean }> {
    const result = await deliverToEach(admins, done, (person) => deliverTo(person, mail, templateKey, facts));
    if (result.failed) return { ok: false, done: result.done, anySent: result.anySent };
    if (deliverable(contactTo)) {
      if (!transport) {
        transport = nodemailer.createTransport({
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          auth: { user, pass },
        });
      }
      try {
        await transport.sendMail({ from: `Comen <${user}>`, to: contactTo, ...mail });
      } catch {
        return { ok: false, done: result.done, anySent: result.anySent };
      }
      return { ok: true, done: result.done, anySent: true };
    }
    return { ok: true, done: result.done, anySent: result.anySent };
  }

  const admins = await loadAdmins();
  if (admins === null) failedQueues.push('admin_tutor_notice_emails', 'content_report_emails');
  const adminNoticesReachable = admins !== null && (deliverable(contactTo) || admins.length > 0);

  if (adminNoticesReachable) {
    const { data: adminClaimed, error: adminClaimError } = await db
      .from('admin_tutor_notice_emails')
      .update({ claimed_at: new Date().toISOString() })
      .is('claimed_at', null)
      .eq('channel', channel)
      .lt('attempts', MAX_ATTEMPTS)
      .select('tutor_id, attempts, delivered_to');
    const adminRows = applyClaimResult(adminClaimError, adminClaimed, failedQueues, 'admin_tutor_notice_emails');

    for (const row of adminRows) {
      const releaseClaim = async (deliveredTo?: string[]) => {
        await db
          .from('admin_tutor_notice_emails')
          .update({ claimed_at: null, attempts: row.attempts + 1, ...(deliveredTo ? { delivered_to: deliveredTo } : {}) })
          .eq('tutor_id', row.tutor_id)
          .eq('channel', channel);
      };
      const { data: tutor } = await db
        .from('tutors')
        .select('display_name, subjects, price_ils, gender, is_test')
        .eq('id', row.tutor_id)
        .maybeSingle();
      if (!tutor) {
        await releaseClaim();
        continue;
      }
      // is_test is often set just after insert (lane emails). Drop the row
      // without email, WhatsApp or an in-app notice.
      if (adminNoticeAction(tutor.is_test === true) === 'skip') {
        await db
          .from('admin_tutor_notice_emails')
          .update({ sent_at: new Date().toISOString() })
          .eq('tutor_id', row.tutor_id)
          .eq('channel', channel);
        continue;
      }
      const mail = buildAdminNewTutorEmail({
        tutorName: tutor.display_name ?? '',
        subjects: tutor.subjects ?? [],
        priceIls: tutor.price_ils ?? 0,
        gender: tutor.gender,
      });
      const result = await deliverAdminNotice(row.delivered_to ?? [], admins ?? [], mail, 'admin_new_tutor', {
        tutorName: tutor.display_name ?? '',
        subjects: tutor.subjects ?? [],
      });
      if (!result.ok) {
        await releaseClaim(result.done);
        continue;
      }
      if (result.anySent) sent++;
      await db
        .from('admin_tutor_notice_emails')
        .update({ sent_at: new Date().toISOString(), delivered_to: result.done })
        .eq('tutor_id', row.tutor_id)
        .eq('channel', channel);
    }
  }

  const statusForKind: Partial<Record<FamilyBookingKind, string>> = {
    confirmed: 'confirmed',
    declined: 'declined',
    auto_declined: 'declined',
    tutor_cancelled: 'cancelled',
    tutor_account_deleted: 'cancelled',
  };

  const { data: familyClaimed, error: familyClaimError } = await db
    .from('family_booking_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('booking_id, kind, attempts, delivered_to');
  const familyRows = applyClaimResult(familyClaimError, familyClaimed, failedQueues, 'family_booking_emails');

  const myLessonsUrl = `${PUBLIC_APP_BASE}/my-bookings`;

  for (const row of familyRows) {
    if (!transport) {
      transport = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
      });
    }
    const kind = row.kind as FamilyBookingKind;
    const markSent = async () => {
      await db
        .from('family_booking_emails')
        .update({ sent_at: new Date().toISOString() })
        .eq('booking_id', row.booking_id)
        .eq('kind', kind)
        .eq('channel', channel);
    };
    const releaseClaim = async (deliveredTo?: string[]) => {
      await db
        .from('family_booking_emails')
        .update({ claimed_at: null, attempts: row.attempts + 1, ...(deliveredTo ? { delivered_to: deliveredTo } : {}) })
        .eq('booking_id', row.booking_id)
        .eq('kind', kind)
        .eq('channel', channel);
    };

    const { data: booking, error: bookingError } = await db
      .from('bookings')
      .select(
        'id, status, cancel_reason, decline_reason, starts_at, ends_at, rescheduled_to, student_profile_id, student_name, tutors(display_name), lesson_types(name)',
      )
      .eq('id', row.booking_id)
      .maybeSingle();
    if (bookingError) {
      await releaseClaim();
      continue;
    }

    if (!booking || !booking.student_profile_id) {
      await markSent();
      continue;
    }

    let newStartsAt: string | undefined;
    let newEndsAt: string | undefined;
    if (kind === 'tutor_rescheduled') {
      if (booking.status !== 'cancelled' || !booking.rescheduled_to) {
        await markSent();
        continue;
      }
      const { data: replacement, error: replacementError } = await db
        .from('bookings')
        .select('starts_at, ends_at, status')
        .eq('id', booking.rescheduled_to)
        .maybeSingle();
      if (replacementError) {
        await releaseClaim();
        continue;
      }
      if (
        !replacement
        || replacement.status === 'cancelled'
        || replacement.status === 'declined'
        || new Date(replacement.starts_at) <= new Date()
      ) {
        await markSent();
        continue;
      }
      newStartsAt = replacement.starts_at;
      newEndsAt = replacement.ends_at;
    } else if (kind === 'tutor_account_deleted') {
      if (
        booking.status !== 'cancelled'
        || booking.cancel_reason !== 'tutor_account_deleted'
      ) {
        await markSent();
        continue;
      }
    } else if (kind === 'auto_declined') {
      if (
        booking.status !== 'declined'
        || booking.cancel_reason !== 'auto_declined'
      ) {
        await markSent();
        continue;
      }
    } else {
      if (
        new Date(booking.starts_at) <= new Date()
        || booking.status !== statusForKind[kind]
      ) {
        await markSent();
        continue;
      }
    }

    const { data: profile, error: profileError } = await db
      .from('student_profiles')
      .select('family_id')
      .eq('id', booking.student_profile_id)
      .maybeSingle();
    if (profileError) {
      await releaseClaim();
      continue;
    }
    if (!profile?.family_id) {
      await markSent();
      continue;
    }

    const { data: members, error: membersError } = await db
      .from('family_members')
      .select('user_id, role, student_profile_id')
      .eq('family_id', profile.family_id);
    if (membersError) {
      await releaseClaim();
      continue;
    }
    const recipientIds = familyRecipientIds(members ?? [], booking.student_profile_id);

    const { subject, text, html } = buildFamilyBookingEmail({
      kind,
      // deno-lint-ignore no-explicit-any
      tutorName: (booking.tutors as any)?.display_name ?? '',
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
      newStartsAt,
      newEndsAt,
      // deno-lint-ignore no-explicit-any
      lessonName: (booking.lesson_types as any)?.name ?? '',
      studentName: booking.student_name ?? '',
      myLessonsUrl,
      declineReason: booking.decline_reason ?? null,
    });

    const recipients: NoticeRecipient[] = [];
    let recipientLookupFailed = false;
    for (const uid of recipientIds) {
      const { data: recipient, error: recipientError } = await db.auth.admin.getUserById(uid);
      if (recipientError) {
        recipientLookupFailed = true;
        break;
      }
      const person = asRecipient(recipient?.user);
      if (person) recipients.push(person);
    }
    if (recipientLookupFailed) {
      await releaseClaim();
      continue;
    }
    if (recipients.length === 0) {
      await markSent();
      continue;
    }

    const familyKey = `family_${kind}` as WhatsAppTemplateKey;
    const delivery = await deliverToEach(recipients, row.delivered_to ?? [], (person) =>
      deliverTo(person, { subject, text, html }, familyKey, {
        // deno-lint-ignore no-explicit-any
        tutorName: (booking.tutors as any)?.display_name ?? '',
        studentName: booking.student_name ?? '',
        startsAt: booking.starts_at,
        endsAt: booking.ends_at,
        newStartsAt,
      }));
    const anySent = delivery.anySent;
    if (delivery.failed) {
      if (anySent) sent++;
      await releaseClaim(delivery.done);
      continue;
    }
    if (anySent) sent++;
    await markSent();
  }

  const { data: reminderClaimed, error: reminderClaimError } = await db
    .from('lesson_reminder_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('booking_id, attempts, delivered_to');
  const reminderRows = applyClaimResult(reminderClaimError, reminderClaimed, failedQueues, 'lesson_reminder_emails');

  for (const row of reminderRows) {
    if (!transport) {
      transport = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user, pass },
      });
    }
    const markSent = async () => {
      await db
        .from('lesson_reminder_emails')
        .update({ sent_at: new Date().toISOString() })
        .eq('booking_id', row.booking_id)
        .eq('channel', channel);
    };
    const releaseClaim = async (deliveredTo?: string[]) => {
      await db
        .from('lesson_reminder_emails')
        .update({ claimed_at: null, attempts: row.attempts + 1, ...(deliveredTo ? { delivered_to: deliveredTo } : {}) })
        .eq('booking_id', row.booking_id)
        .eq('channel', channel);
    };

    const { data: booking, error: bookingError } = await db
      .from('bookings')
      .select(
        'id, status, starts_at, ends_at, student_profile_id, student_name, tutors(display_name, online, in_person, regions, base_locality:localities(name_he)), lesson_types(name)',
      )
      .eq('id', row.booking_id)
      .maybeSingle();
    if (bookingError) {
      await releaseClaim();
      continue;
    }
    if (
      !booking
      || !booking.student_profile_id
      || booking.status !== 'confirmed'
      || new Date(booking.starts_at) <= new Date()
    ) {
      await markSent();
      continue;
    }

    const { data: profile, error: profileError } = await db
      .from('student_profiles')
      .select('family_id')
      .eq('id', booking.student_profile_id)
      .maybeSingle();
    if (profileError) {
      await releaseClaim();
      continue;
    }
    if (!profile?.family_id) {
      await markSent();
      continue;
    }

    const { data: members, error: membersError } = await db
      .from('family_members')
      .select('user_id, role, student_profile_id')
      .eq('family_id', profile.family_id);
    if (membersError) {
      await releaseClaim();
      continue;
    }
    const recipientIds = familyRecipientIds(members ?? [], booking.student_profile_id);

    // deno-lint-ignore no-explicit-any
    const tutor = booking.tutors as any;
    const locationLine = tutor
      ? formatLessonLocationForEmail({
        online: tutor.online ?? false,
        in_person: tutor.in_person ?? false,
        regions: tutor.regions ?? [],
        baseLocalityName: tutor.base_locality?.name_he,
      })
      : '';

    const { subject, text, html } = buildLessonReminderEmail({
      tutorName: tutor?.display_name ?? '',
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
      // deno-lint-ignore no-explicit-any
      lessonName: (booking.lesson_types as any)?.name ?? '',
      studentName: booking.student_name ?? '',
      locationLine,
      myLessonsUrl,
    });

    const recipients: NoticeRecipient[] = [];
    let recipientLookupFailed = false;
    for (const uid of recipientIds) {
      const { data: recipient, error: recipientError } = await db.auth.admin.getUserById(uid);
      if (recipientError) {
        recipientLookupFailed = true;
        break;
      }
      const person = asRecipient(recipient?.user);
      if (person) recipients.push(person);
    }
    if (recipientLookupFailed) {
      await releaseClaim();
      continue;
    }
    if (recipients.length === 0) {
      await markSent();
      continue;
    }

    const delivery = await deliverToEach(recipients, row.delivered_to ?? [], (person) =>
      deliverTo(person, { subject, text, html }, 'lesson_reminder', {
        tutorName: tutor?.display_name ?? '',
        studentName: booking.student_name ?? '',
        startsAt: booking.starts_at,
        endsAt: booking.ends_at,
        locationLine,
      }));
    const anySent = delivery.anySent;
    if (delivery.failed) {
      if (anySent) sent++;
      await releaseClaim(delivery.done);
      continue;
    }
    if (anySent) sent++;
    await markSent();
  }

  if (contactTo) {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: contactClaimed, error: contactClaimError } = await db
      .from('contact_messages')
      .update({ claimed_at: nowIso })
      .is('sent_at', null)
      .is('claimed_at', null)
      .lt('attempts', MAX_ATTEMPTS)
      .gte('created_at', sevenDaysAgo)
      .select('id, category, message, reply_email, user_id, attempts');
    const contactRows = applyClaimResult(contactClaimError, contactClaimed, failedQueues, 'contact_messages');

    for (const row of contactRows) {
      if (!transport) {
        transport = nodemailer.createTransport({
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          auth: { user, pass },
        });
      }
      const category = row.category as ContactCategory;
      const message = row.message;
      const replyEmail = row.reply_email ?? '';
      const signedIn = row.user_id !== null;
      try {
        await transport.sendMail({
          from: `Comen <${user}>`,
          to: contactTo,
          subject: contactSubject(category),
          text: contactBody({ category, message, replyEmail, signedIn }),
          html: contactBodyHtml({ category, message, replyEmail, signedIn }),
          ...(replyEmail ? { replyTo: replyEmail } : {}),
        });
      } catch {
        await db
          .from('contact_messages')
          .update({ claimed_at: null, attempts: row.attempts + 1 })
          .eq('id', row.id);
        continue;
      }
      sent++;
      await db
        .from('contact_messages')
        .update({ sent_at: new Date().toISOString() })
        .eq('id', row.id);
    }
  }

  if (adminNoticesReachable) {
    const { data: reportClaimed, error: reportClaimError } = await db
      .from('content_report_emails')
      .update({ claimed_at: new Date().toISOString() })
      .is('claimed_at', null)
      .eq('channel', channel)
      .lt('attempts', MAX_ATTEMPTS)
      .select('report_id, attempts, delivered_to');
    const reportRows = applyClaimResult(reportClaimError, reportClaimed, failedQueues, 'content_report_emails');

    for (const row of reportRows) {
      const markSent = async (deliveredTo?: string[]) => {
        await db
          .from('content_report_emails')
          .update({ sent_at: new Date().toISOString(), ...(deliveredTo ? { delivered_to: deliveredTo } : {}) })
          .eq('report_id', row.report_id)
          .eq('channel', channel);
      };
      const { data: report } = await db
        .from('content_reports')
        .select('target_type, reason, details')
        .eq('id', row.report_id)
        .maybeSingle();
      if (!report) {
        await markSent();
        continue;
      }
      const mail = buildContentReportEmail({
        targetType: report.target_type,
        reason: report.reason,
        details: report.details ?? '',
        reportId: row.report_id,
      });
      const result = await deliverAdminNotice(row.delivered_to ?? [], admins ?? [], mail, 'admin_content_report', {
        reportTarget: REPORT_TARGET_LABELS[report.target_type],
        reportReason: REPORT_REASON_LABELS[report.reason],
      });
      if (!result.ok) {
        await db
          .from('content_report_emails')
          .update({ claimed_at: null, attempts: row.attempts + 1, delivered_to: result.done })
          .eq('report_id', row.report_id)
          .eq('channel', channel);
        continue;
      }
      if (result.anySent) sent++;
      await markSent(result.done);
    }
  }

  const { data: nudgeClaimed, error: nudgeClaimError } = await db
    .from('tutor_pending_nudge_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('booking_id, attempts');
  const nudgeRows = applyClaimResult(nudgeClaimError, nudgeClaimed, failedQueues, 'tutor_pending_nudge_emails');

  for (const row of nudgeRows) {
    const markSent = async () => {
      await db
        .from('tutor_pending_nudge_emails')
        .update({ sent_at: new Date().toISOString() })
        .eq('booking_id', row.booking_id)
        .eq('channel', channel);
    };
    const releaseClaim = async () => {
      await db
        .from('tutor_pending_nudge_emails')
        .update({ claimed_at: null, attempts: row.attempts + 1 })
        .eq('booking_id', row.booking_id)
        .eq('channel', channel);
    };
    const { data: booking, error: bookingError } = await db
      .from('bookings')
      .select('status, tutor_id, starts_at, ends_at, student_name, tutors(display_name, is_demo), lesson_types(name)')
      .eq('id', row.booking_id)
      .maybeSingle();
    if (bookingError) {
      await releaseClaim();
      continue;
    }
    // deno-lint-ignore no-explicit-any
    const tutor = booking?.tutors as any;
    // deno-lint-ignore no-explicit-any
    const lessonName = ((booking?.lesson_types as any)?.name ?? '') as string;
    if (!booking || booking.status !== 'pending' || !booking.tutor_id || tutor?.is_demo) {
      await markSent();
      continue;
    }
    const { data: tutorUser, error: tutorUserError } = await db.auth.admin.getUserById(booking.tutor_id);
    if (tutorUserError) {
      await releaseClaim();
      continue;
    }
    const person = asRecipient(tutorUser?.user);
    const mail = buildPendingNudgeEmail({
      tutorName: tutor?.display_name ?? '',
      studentName: booking.student_name ?? '',
      lessonName,
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
    });
    const outcome = await deliverTo(person, mail, 'tutor_pending_nudge', {
      tutorName: tutor?.display_name ?? '',
      studentName: booking.student_name ?? '',
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
    });
    await settle(outcome, markSent, releaseClaim);
  }

  const { data: digestClaimed, error: digestClaimError } = await db
    .from('tutor_weekly_digest_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('tutor_id, week_start, attempts');
  const digestRows = applyClaimResult(digestClaimError, digestClaimed, failedQueues, 'tutor_weekly_digest_emails');

  for (const row of digestRows) {
    const weekStart = String(row.week_start).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
      await db
        .from('tutor_weekly_digest_emails')
        .update({ sent_at: new Date().toISOString() })
        .eq('tutor_id', row.tutor_id)
        .eq('week_start', row.week_start)
        .eq('channel', channel);
      continue;
    }
    const markSent = async () => {
      await db
        .from('tutor_weekly_digest_emails')
        .update({ sent_at: new Date().toISOString() })
        .eq('tutor_id', row.tutor_id)
        .eq('week_start', row.week_start)
        .eq('channel', channel);
    };
    const releaseClaim = async () => {
      await db
        .from('tutor_weekly_digest_emails')
        .update({ claimed_at: null, attempts: row.attempts + 1 })
        .eq('tutor_id', row.tutor_id)
        .eq('week_start', row.week_start)
        .eq('channel', channel);
    };
    const { data: tutor, error: tutorError } = await db
      .from('tutors')
      .select('display_name, weekly_digest_opt_in, is_demo')
      .eq('id', row.tutor_id)
      .maybeSingle();
    if (tutorError) {
      await releaseClaim();
      continue;
    }
    if (!tutor || !weeklyDigestCandidate(tutor.weekly_digest_opt_in, tutor.is_demo)) {
      await markSent();
      continue;
    }
    const { data: tutorUser, error: tutorUserError } = await db.auth.admin.getUserById(row.tutor_id);
    if (tutorUserError) {
      await releaseClaim();
      continue;
    }
    const pastStart = addDays(weekStart, -7);
    const [rulesRes, offRes, bookingsRes, studentsRes, seriesRes, entriesRes, typesRes] = await Promise.all([
      db.from('availability_rules').select('weekday, start_min, end_min').eq('tutor_id', row.tutor_id),
      db.from('time_off').select('first_day, last_day').eq('tutor_id', row.tutor_id),
      db
        .from('bookings')
        .select('id, starts_at, ends_at, status, student_name, lesson_type_id, paid_via, cancel_reason, lesson_types(name)')
        .eq('tutor_id', row.tutor_id)
        .in('status', ['pending', 'confirmed', 'cancelled'])
        .gte('starts_at', zonedToUtc(pastStart, 0).toISOString())
        .lt('starts_at', zonedToUtc(addDays(weekStart, 7), 0).toISOString()),
      db.from('tutor_students').select('id, name, active').eq('tutor_id', row.tutor_id),
      db
        .from('tutor_lesson_series')
        .select('id, tutor_student_id, weekday, start_min, minutes, first_day, last_day, lesson_type_id')
        .eq('tutor_id', row.tutor_id),
      db.from('tutor_lesson_entries').select('series_id, occurrence_day, cancelled, moved_to').eq('tutor_id', row.tutor_id),
      db.from('lesson_types').select('id, price_ils').eq('tutor_id', row.tutor_id),
    ]);
    if (
      rulesRes.error ||
      offRes.error ||
      bookingsRes.error ||
      studentsRes.error ||
      seriesRes.error ||
      entriesRes.error ||
      typesRes.error
    ) {
      await releaseClaim();
      continue;
    }
    // Marks are paged: a single response stops at 1000 rows and would drop
    // paid lessons out of the shekel total. Booking marks are only for the
    // rows already loaded (the two weeks). Series marks follow the series,
    // including a lesson moved in from an earlier day.
    const pageRows = async <T>(
      run: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
    ): Promise<{ data: T[]; error: { message: string } | null }> => {
      const page = 1000;
      const rows: T[] = [];
      for (let from = 0; ; from += page) {
        const { data, error } = await run(from, from + page - 1);
        if (error) return { data: rows, error };
        const batch = data ?? [];
        rows.push(...batch);
        if (batch.length < page) return { data: rows, error: null };
      }
    };
    const bookingIds = (bookingsRes.data ?? []).map((item) => item.id as string);
    const seriesIds = (seriesRes.data ?? []).map((item) => item.id as string);
    const [bookingMarksRes, lessonMarksRes] = await Promise.all([
      bookingIds.length === 0
        ? Promise.resolve({ data: [] as { booking_id: string; mark: string }[], error: null })
        : pageRows((from, to) =>
            db
              .from('booking_lesson_marks')
              .select('booking_id, mark')
              .in('booking_id', bookingIds)
              .order('booking_id', { ascending: true })
              .range(from, to),
          ),
      seriesIds.length === 0
        ? Promise.resolve({ data: [] as { series_id: string; occurrence_day: string; mark: string }[], error: null })
        : pageRows((from, to) =>
            db
              .from('tutor_lesson_marks')
              .select('series_id, occurrence_day, mark')
              .in('series_id', seriesIds)
              .order('series_id', { ascending: true })
              .order('occurrence_day', { ascending: true })
              .range(from, to),
          ),
    ]);
    if (bookingMarksRes.error || lessonMarksRes.error) {
      await releaseClaim();
      continue;
    }
    const asMark = (value: unknown): DigestMark | null =>
      value === 'cash' || value === 'bit' || value === 'paybox' || value === 'no_show' ? value : null;
    const prices = new Map(
      (typesRes.data ?? []).map((row) => [row.id as string, row.price_ils as number]),
    );
    const bookingMarks = new Map(
      (bookingMarksRes.data ?? []).map((row) => [row.booking_id as string, asMark(row.mark)]),
    );
    const lessonMarks = new Map<string, DigestMark>();
    for (const markRow of lessonMarksRes.data ?? []) {
      const mark = asMark(markRow.mark);
      if (mark) lessonMarks.set(`${markRow.series_id}|${markRow.occurrence_day}`, mark);
    }
    const priceOf = (typeId: string | null): number | null => {
      if (typeId === null || !prices.has(typeId)) return null;
      return prices.get(typeId) ?? null;
    };
    const students = new Map(
      (studentsRes.data ?? []).map((student) => [
        student.id as string,
        { name: student.name as string, active: student.active === true },
      ]),
    );
    const rules: DigestRule[] = (rulesRes.data ?? []).map((rule) => ({
      weekday: rule.weekday,
      startMin: rule.start_min,
      endMin: rule.end_min,
    }));
    const timeOff: DigestTimeOff[] = (offRes.data ?? []).map((span) => ({
      firstDay: span.first_day,
      lastDay: span.last_day,
    }));
    const bookings: DigestBooking[] = (bookingsRes.data ?? []).map((booking) => ({
      startsAt: booking.starts_at,
      endsAt: booking.ends_at,
      status: booking.status,
      studentName: booking.student_name ?? '',
      // deno-lint-ignore no-explicit-any
      lessonName: ((booking.lesson_types as any)?.name ?? '') as string,
      cancelReason: typeof booking.cancel_reason === 'string' ? booking.cancel_reason : null,
      paidVia: booking.paid_via === 'bit' || booking.paid_via === 'paybox' ? booking.paid_via : null,
      mark: bookingMarks.get(booking.id) ?? null,
      priceIls: priceOf(typeof booking.lesson_type_id === 'string' ? booking.lesson_type_id : null),
    }));
    const series: DigestSeries[] = (seriesRes.data ?? [])
      .filter((item) => students.has(item.tutor_student_id))
      .map((item) => ({
        id: item.id,
        studentName: students.get(item.tutor_student_id)?.name ?? '',
        weekday: item.weekday,
        startMin: item.start_min,
        minutes: item.minutes,
        firstDay: item.first_day,
        lastDay: item.last_day,
        active: students.get(item.tutor_student_id)?.active === true,
        lessonTypeId: typeof item.lesson_type_id === 'string' ? item.lesson_type_id : null,
      }));
    const entries: DigestEntry[] = (entriesRes.data ?? []).map((entry) => ({
      seriesId: entry.series_id,
      occurrenceDay: entry.occurrence_day,
      cancelled: entry.cancelled,
      movedTo: entry.moved_to,
    }));
    const mail = buildWeeklyDigestEmail({
      tutorName: tutor.display_name ?? '',
      weekStart,
      now: new Date(),
      rules,
      timeOff,
      bookings,
      series,
      entries,
      prices,
      lessonMarks,
    });
    const person = asRecipient(tutorUser?.user);
    const outcome = await deliverTo(person, mail, digestWhatsAppKey(templateSids.has('tutor_weekly_digest_v2')), {
      tutorName: tutor.display_name ?? '',
      lessonCount: mail.lessonCount,
      pastLessonCount: mail.money.past.lessons,
      pastPaidIls: mail.money.past.paidIls,
      upcomingLessonCount: mail.money.upcoming.lessons,
      upcomingExpectedIls: mail.money.upcoming.expectedIls,
      pastCancellations: mail.money.past.cancellations,
      upcomingPending: mail.money.pending,
    });
    await settle(outcome, markSent, releaseClaim);
  }

  if (failedQueues.length > 0) {
    console.error(`send-tutor-notices: queues failed: ${failedQueues.join(',')}`);
    return new Response('queue failed', { status: 500 });
  }
  return Response.json({ sent });
});