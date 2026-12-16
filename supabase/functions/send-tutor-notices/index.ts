// Supabase Edge Function (Deno): emails a tutor when a lesson was cancelled
// (outbox tutor_cancel_emails, filled by delete_my_account or
// set_booking_status). Scheduled every 10 minutes (migration 0024). It does
// nothing unless NOTICE_EMAIL_ENABLED is 'true' and the x-cron-secret header
// equals CRON_SECRET. Sends through Gmail SMTP on port 465 (implicit TLS;
// Edge blocks 25 and 587) with SMTP_USER / SMTP_PASS.
import { createClient } from 'npm:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6';

import { cronSecretMatches } from '../cronSecret.ts';
import { contactBody, contactBodyHtml, contactSubject, type ContactCategory } from '../contact/contact.ts';
import { buildAdminNewTutorEmail } from './adminNotice.ts';
import { buildContentReportEmail } from './reportNotice.ts';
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
  familyRecipientIds,
  PUBLIC_APP_BASE,
} from './notices.ts';
import { STALE_OUTBOX_TABLES, staleClaimCutoffIso } from './staleClaims.ts';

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
      const to = tutorUser?.user?.email;
      if (!deliverable(to)) {
        await markDone();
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
      try {
        await transport.sendMail({ from: `מפגש <${user}>`, to, subject, text, html });
      } catch {
        await releaseClaim();
        continue;
      }
      sent++;
      await markDone();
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
    const to = tutorUser?.user?.email;
    if (!deliverable(to)) {
      await markDone();
      continue;
    }
    const { data: tutor } = await db
      .from('tutors')
      .select('display_name, subjects, price_ils, gender, status')
      .eq('id', row.tutor_id)
      .maybeSingle();
    if (!tutor) {
      await releaseClaim();
      continue;
    }
    const delivery = alertDelivery(tutor.status, await tutorIsListable(db, row.tutor_id));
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
    try {
      await transport.sendMail({
        from: `מפגש <${user}>`,
        to,
        subject,
        text,
        html,
        headers: {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      });
    } catch {
      await releaseClaim();
      continue;
    }
    sent++;
    await markDone();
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
      const to = tutorUser?.user?.email;
      if (!deliverable(to)) {
        await markDone();
        continue;
      }
      if (!transport) {
        transport = nodemailer.createTransport({
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          auth: { user, pass },
        });
      }
      const { subject, text, html } = buildNewBookingEmail({
        // deno-lint-ignore no-explicit-any
        tutorName: (b.tutors as any)?.display_name ?? '',
        startsAt: b.starts_at,
        // deno-lint-ignore no-explicit-any
        lessonName: (b.lesson_types as any)?.name ?? '',
        studentName: b.student_name ?? '',
        confirmed: b.status === 'confirmed',
        dashboardUrl,
      });
      try {
        await transport.sendMail({ from: `מפגש <${user}>`, to, subject, text, html });
      } catch {
        await db
          .from('tutor_booking_emails')
          .update({ claimed_at: null, attempts: row.attempts + 1 })
          .eq('booking_id', row.booking_id)
          .eq('channel', channel);
        continue;
      }
      sent++;
      await markDone();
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
    const to = tutorUser?.user?.email;
    if (!deliverable(to)) {
      await markDone();
      continue;
    }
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
    try {
      await transport.sendMail({ from: `מפגש <${user}>`, to, subject, text, html });
    } catch {
      await releaseClaim();
      continue;
    }
    sent++;
    await markDone();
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
    const to = tutorUser?.user?.email;
    if (!deliverable(to)) {
      await markDone();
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
    try {
      await transport.sendMail({ from: `מפגש <${user}>`, to, subject, text, html });
    } catch {
      await releaseClaim();
      continue;
    }
    sent++;
    await markDone();
  }

  const contactTo = Deno.env.get('CONTACT_TO') ?? '';
  if (deliverable(contactTo)) {
    const { data: adminClaimed, error: adminClaimError } = await db
      .from('admin_tutor_notice_emails')
      .update({ claimed_at: new Date().toISOString() })
      .is('claimed_at', null)
      .eq('channel', channel)
      .lt('attempts', MAX_ATTEMPTS)
      .select('tutor_id, attempts');
    const adminRows = applyClaimResult(adminClaimError, adminClaimed, failedQueues, 'admin_tutor_notice_emails');

    for (const row of adminRows) {
      if (!transport) {
        transport = nodemailer.createTransport({
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          auth: { user, pass },
        });
      }
      const { data: tutor } = await db
        .from('tutors')
        .select('display_name, subjects, price_ils, gender')
        .eq('id', row.tutor_id)
        .maybeSingle();
      if (!tutor) {
        await db
          .from('admin_tutor_notice_emails')
          .update({ claimed_at: null, attempts: row.attempts + 1 })
          .eq('tutor_id', row.tutor_id)
          .eq('channel', channel);
        continue;
      }
      const { subject, text, html } = buildAdminNewTutorEmail({
        tutorName: tutor.display_name ?? '',
        subjects: tutor.subjects ?? [],
        priceIls: tutor.price_ils ?? 0,
        gender: tutor.gender,
      });
      try {
        await transport.sendMail({
          from: `מפגש <${user}>`,
          to: contactTo,
          subject,
          text,
          html,
        });
      } catch {
        await db
          .from('admin_tutor_notice_emails')
          .update({ claimed_at: null, attempts: row.attempts + 1 })
          .eq('tutor_id', row.tutor_id)
          .eq('channel', channel);
        continue;
      }
      sent++;
      await db
        .from('admin_tutor_notice_emails')
        .update({ sent_at: new Date().toISOString() })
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
    .select('booking_id, kind, attempts');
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
    const releaseClaim = async () => {
      await db
        .from('family_booking_emails')
        .update({ claimed_at: null, attempts: row.attempts + 1 })
        .eq('booking_id', row.booking_id)
        .eq('kind', kind)
        .eq('channel', channel);
    };

    const { data: booking, error: bookingError } = await db
      .from('bookings')
      .select(
        'id, status, cancel_reason, starts_at, ends_at, rescheduled_to, student_profile_id, student_name, tutors(display_name), lesson_types(name)',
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
    });

    const targets: string[] = [];
    let recipientLookupFailed = false;
    for (const uid of recipientIds) {
      const { data: recipient, error: recipientError } = await db.auth.admin.getUserById(uid);
      if (recipientError) {
        recipientLookupFailed = true;
        break;
      }
      const to = recipient?.user?.email;
      if (deliverable(to)) targets.push(to!);
    }
    if (recipientLookupFailed) {
      await releaseClaim();
      continue;
    }
    if (targets.length === 0) {
      await markSent();
      continue;
    }

    let sendFailed = false;
    for (const to of targets) {
      try {
        await transport.sendMail({ from: `מפגש <${user}>`, to, subject, text, html });
      } catch {
        sendFailed = true;
        break;
      }
    }
    if (sendFailed) {
      await releaseClaim();
      continue;
    }
    sent++;
    await markSent();
  }

  const { data: reminderClaimed, error: reminderClaimError } = await db
    .from('lesson_reminder_emails')
    .update({ claimed_at: new Date().toISOString() })
    .is('claimed_at', null)
    .eq('channel', channel)
    .lt('attempts', MAX_ATTEMPTS)
    .select('booking_id, attempts');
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
    const releaseClaim = async () => {
      await db
        .from('lesson_reminder_emails')
        .update({ claimed_at: null, attempts: row.attempts + 1 })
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

    const targets: string[] = [];
    let recipientLookupFailed = false;
    for (const uid of recipientIds) {
      const { data: recipient, error: recipientError } = await db.auth.admin.getUserById(uid);
      if (recipientError) {
        recipientLookupFailed = true;
        break;
      }
      const to = recipient?.user?.email;
      if (deliverable(to)) targets.push(to!);
    }
    if (recipientLookupFailed) {
      await releaseClaim();
      continue;
    }
    if (targets.length === 0) {
      await markSent();
      continue;
    }

    let sendFailed = false;
    for (const to of targets) {
      try {
        await transport.sendMail({ from: `מפגש <${user}>`, to, subject, text, html });
      } catch {
        sendFailed = true;
        break;
      }
    }
    if (sendFailed) {
      await releaseClaim();
      continue;
    }
    sent++;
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
          from: `מפגש <${user}>`,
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

  if (deliverable(contactTo)) {
    const { data: reportClaimed, error: reportClaimError } = await db
      .from('content_report_emails')
      .update({ claimed_at: new Date().toISOString() })
      .is('claimed_at', null)
      .eq('channel', channel)
      .lt('attempts', MAX_ATTEMPTS)
      .select('report_id, attempts');
    const reportRows = applyClaimResult(reportClaimError, reportClaimed, failedQueues, 'content_report_emails');

    for (const row of reportRows) {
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
          .from('content_report_emails')
          .update({ sent_at: new Date().toISOString() })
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
      try {
        await transport.sendMail({
          from: `מפגש <${user}>`,
          to: contactTo,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
        });
      } catch {
        await db
          .from('content_report_emails')
          .update({ claimed_at: null, attempts: row.attempts + 1 })
          .eq('report_id', row.report_id)
          .eq('channel', channel);
        continue;
      }
      sent++;
      await markSent();
    }
  }

  if (failedQueues.length > 0) {
    console.error(`send-tutor-notices: queues failed: ${failedQueues.join(',')}`);
    return new Response('queue failed', { status: 500 });
  }
  return Response.json({ sent });
});