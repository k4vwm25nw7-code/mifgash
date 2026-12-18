import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import type { ContactCategory } from './contact';
import {
  avatarCleanupOnFailedSave,
  isUuid,
  tutorQueryFilters,
  type AvailabilityRule,
  type BookingStatus,
  type BusyRange,
  type LessonEntry,
  type LessonSeries,
  type LessonType,
  type Locality,
  type MyReview,
  type LessonMark,
  type PaidVia,
  type TimeOff,
  type TeachingMode,
  type Tutor,
  type TutorContact,
  type TutorFilters,
  type TutorSettings,
  type TutorStudent,
  type TutorStudentFields,
  type TutorStats,
  type TutorStatus,
} from './domain';
import { invitePeekFromRpc, type InvitePeekRow } from './invitePeek';
import {
  blockedUserIds,
  isReportReason,
  isReportTargetType,
  validateReportDetails,
  type BlockRelation,
  type ReportReason,
  type ReportTargetType,
} from './moderation';
import { hasAdminAccess } from './nav';
import { shouldSyncBookingStatus } from './googleCalendar';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { getSupabase } from './supabase';
import { fetchAll } from './paging';

export type Role = 'student' | 'tutor' | 'admin';

// photo_url is written only by uploadAvatar and removeAvatar; the server
// derives coverage_locality_ids.
export type TutorInput = Omit<
  Tutor,
  'id' | 'status' | 'is_demo' | 'price_ils' | 'photo_url' | 'coverage_locality_ids' | keyof TutorSettings
>;

export type TutorPrivate = {
  tutor_id: string;
  payment_url: string | null;
  payment_phone: string | null;
  accepts_bit: boolean;
  accepts_paybox: boolean;
  accepts_cash: boolean;
};

export type Booking = {
  id: string;
  // Who the lesson is for; the name snapshots are taken when it is booked.
  student_profile_id: string | null;
  student_name: string;
  // The parent who booked it, when that is not the student; else ''.
  booked_by_name: string;
  tutor_id: string | null;
  lesson_type_id: string | null;
  starts_at: string;
  ends_at: string;
  note: string;
  status: BookingStatus;
  created_at: string;
  // The tutor's cancel window when the booking was made; readable even when
  // the tutor is unlisted and `tutors` is null.
  cancel_window_hours: number;
  // Set by the tutor once a confirmed lesson is paid; null means unpaid.
  paid_via: PaidVia | null;
  // Why the server cancelled it; null only on legacy cancelled rows.
  cancel_reason:
    | 'student_account_deleted'
    | 'student_cancelled'
    | 'tutor_cancelled'
    | 'rescheduled'
    | 'tutor_account_deleted'
    | 'auto_declined'
    | null;
  // The booking that replaced this one when it was moved (migration 0044).
  rescheduled_to: string | null;
  tutors:
    | ({ display_name: string; photo_url: string | null; online: boolean; in_person: boolean; regions: string[];
        subjects: string[];
        is_demo?: boolean;
        base_locality: { name_he: string } | null } & TutorContact)
    | null;
  lesson_types: { name: string } | null;
};

export type Review = {
  id: string;
  rating: number;
  body: string;
  created_at: string;
  // Set when the review was edited.
  updated_at: string | null;
  student_first_name: string;
};

export type BookingResult = { booking_id: string; booking_status: BookingStatus };

const TUTOR_COLUMNS =
  'id, display_name, photo_url, bio, subjects, levels, bagrut_units, regions, online, in_person, price_ils, status, is_demo, ' +
  'phone, email, whatsapp, buffer_min, horizon_days, min_notice_hours, cancel_window_hours, auto_confirm, ' +
  'base_locality_id, radius_km, extra_locality_ids, excluded_locality_ids, coverage_locality_ids, at_home, gender';
// Search and favorites cards also show the main service's price.
const TUTOR_CARD_COLUMNS = `${TUTOR_COLUMNS}, services:lesson_types(name, minutes, price_ils)`;
const BOOKING_COLUMNS =
  'id, student_profile_id, student_name, booked_by_name, tutor_id, lesson_type_id, starts_at, ends_at, note, status, created_at, cancel_window_hours, paid_via, cancel_reason, rescheduled_to, ' +
  'tutors(display_name, photo_url, phone, email, whatsapp, online, in_person, regions, subjects, is_demo, base_locality:localities(name_he)), ' +
  'lesson_types(name)';

function check<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

export async function registerPushToken(token: string, platform: 'ios' | 'android'): Promise<void> {
  const { error } = await getSupabase().rpc('register_push_token', { p_token: token, p_platform: platform });
  if (error) throw new Error(error.message);
}

export async function deletePushToken(token: string): Promise<void> {
  const { error } = await getSupabase().from('push_tokens').delete().eq('token', token);
  if (error) throw new Error(error.message);
}

export type WhatsappConsent = { optedIn: boolean; promptedAt: string | null };

const consentListeners = new Set<() => void>();

// The prompt and the settings switch both read this column. Either write wakes the other.
export function subscribeWhatsappConsent(listener: () => void): () => void {
  consentListeners.add(listener);
  return () => consentListeners.delete(listener);
}

function notifyWhatsappConsent(): void {
  for (const listener of consentListeners) listener();
}

export async function getWhatsappOptIn(userId: string): Promise<boolean> {
  const row = check(
    await getSupabase().from('profiles').select('whatsapp_opt_in').eq('id', userId).single<{ whatsapp_opt_in: boolean | null }>(),
  );
  return row.whatsapp_opt_in === true;
}

export async function getWhatsappConsent(userId: string): Promise<WhatsappConsent> {
  const row = check(
    await getSupabase()
      .from('profiles')
      .select('whatsapp_opt_in, whatsapp_prompted_at')
      .eq('id', userId)
      .single<{ whatsapp_opt_in: boolean | null; whatsapp_prompted_at: string | null }>(),
  );
  return { optedIn: row.whatsapp_opt_in === true, promptedAt: row.whatsapp_prompted_at };
}

async function writeWhatsappChoice(optedIn: boolean, prompted: boolean): Promise<void> {
  const { data, error: userError } = await getSupabase().auth.getUser();
  if (userError || !data.user) throw new Error('not signed in');
  const patch: { whatsapp_opt_in: boolean; whatsapp_prompted_at?: string } = { whatsapp_opt_in: optedIn };
  if (prompted) patch.whatsapp_prompted_at = new Date().toISOString();
  const { data: saved, error } = await getSupabase()
    .from('profiles')
    .update(patch)
    .eq('id', data.user.id)
    .select('whatsapp_prompted_at');
  if (error) throw new Error(error.message);
  // PostgREST returns an array. A client mock may return the row object itself.
  const rows = (Array.isArray(saved) ? saved : saved ? [saved] : []) as { whatsapp_prompted_at?: string | null }[];
  if (prompted && !rows.some((row) => row?.whatsapp_prompted_at)) throw new Error('not saved');
  notifyWhatsappConsent();
}

export async function setWhatsappOptIn(value: boolean): Promise<void> {
  await writeWhatsappChoice(value, true);
}

export async function answerWhatsappPrompt(optedIn: boolean): Promise<void> {
  await writeWhatsappChoice(optedIn, true);
}

export type InAppNotice = { id: string; title: string; body: string; created_at: string };

export async function listInAppNotices(): Promise<InAppNotice[]> {
  const { data, error } = await getSupabase()
    .from('in_app_notices')
    .select('id, title, body, created_at')
    .is('read_at', null)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []) as InAppNotice[];
}

export async function markInAppNoticeRead(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('in_app_notices')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function getWeeklyDigestOptIn(userId: string): Promise<boolean> {
  const row = check(
    await getSupabase()
      .from('tutors')
      .select('weekly_digest_opt_in')
      .eq('id', userId)
      .maybeSingle<{ weekly_digest_opt_in: boolean | null }>(),
  );
  return row?.weekly_digest_opt_in === true;
}

export async function setWeeklyDigestOptIn(value: boolean): Promise<void> {
  const { data, error: userError } = await getSupabase().auth.getUser();
  if (userError || !data.user) throw new Error('not signed in');
  const { error } = await getSupabase()
    .from('tutors')
    .update({ weekly_digest_opt_in: value })
    .eq('id', data.user.id);
  if (error) throw new Error(error.message);
}

// The login's role and its admin rights (same rule as is_admin() in SQL).
export async function getMyRole(userId: string): Promise<{ role: Role; isAdmin: boolean }> {
  const row = check(
    await getSupabase()
      .from('profiles')
      .select('role, is_admin')
      .eq('id', userId)
      .single<{ role: Role; is_admin: boolean | null }>(),
  );
  return { role: row.role, isAdmin: hasAdminAccess(row.role, row.is_admin) };
}

export async function getTutor(id: string): Promise<Tutor | null> {
  if (!isUuid(id)) return null;
  return check(
    await getSupabase().from('tutors').select(TUTOR_COLUMNS).eq('id', id).maybeSingle<Tutor>(),
  );
}

export async function getTutorPrivate(tutorId: string): Promise<TutorPrivate | null> {
  return check(
    await getSupabase()
      .from('tutor_private')
      .select('tutor_id, payment_url, payment_phone, accepts_bit, accepts_paybox, accepts_cash')
      .eq('tutor_id', tutorId)
      .maybeSingle<TutorPrivate>(),
  );
}

export async function listTutorPrivate(tutorIds: string[]): Promise<TutorPrivate[]> {
  if (tutorIds.length === 0) return [];
  return check(
    await getSupabase()
      .from('tutor_private')
      .select('tutor_id, payment_url, payment_phone, accepts_bit, accepts_paybox, accepts_cash')
      .in('tutor_id', tutorIds)
      .returns<TutorPrivate[]>(),
  );
}

// Inserts on first save, updates afterwards (column grants forbid upserting the key).
// Existence is checked per table so a half-finished first save can be completed.
export async function saveTutor(
  userId: string,
  tutor: TutorInput,
  priv: Omit<TutorPrivate, 'tutor_id'>,
): Promise<void> {
  const db = getSupabase();
  const [existingTutor, existingPrivate] = await Promise.all([getTutor(userId), getTutorPrivate(userId)]);
  check(
    existingTutor
      ? await db.from('tutors').update(tutor).eq('id', userId)
      : await db.from('tutors').insert({ id: userId, ...tutor }),
  );
  check(
    existingPrivate
      ? await db.from('tutor_private').update(priv).eq('tutor_id', userId)
      : await db.from('tutor_private').insert({ tutor_id: userId, ...priv }),
  );
}

// One fixed object per tutor, so replacing a photo leaves no orphans; the ?v=
// suffix makes the new photo a new URL for every cache.
const AVATARS = 'avatars';
const avatarPath = (userId: string) => `${userId}/avatar.jpg`;
const AVATAR_UPLOAD_TIMEOUT_MS = 30_000;

// Uploads the JPEG and points the tutor's photo_url at it; returns the URL.
// If that update fails, a first upload is removed again so no orphan is left.
export async function uploadAvatar(userId: string, jpeg: Blob | ArrayBuffer): Promise<string> {
  const db = getSupabase();
  const bucket = db.storage.from(AVATARS);
  const previous = check(
    await db.from('tutors').select('photo_url').eq('id', userId).single<{ photo_url: string | null }>(),
  ).photo_url;
  const upload = bucket.upload(avatarPath(userId), jpeg, { contentType: 'image/jpeg', upsert: true, cacheControl: '3600' });
  // A hung upload ends in an error before photo_url changes.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('avatar upload timed out')), AVATAR_UPLOAD_TIMEOUT_MS);
  });
  try {
    check(await Promise.race([upload, timeout]));
  } finally {
    clearTimeout(timer);
  }
  const url = `${bucket.getPublicUrl(avatarPath(userId)).data.publicUrl}?v=${Date.now().toString(36)}`;
  // single() turns an update that matched no row into an error as well.
  const saved = await db.from('tutors').update({ photo_url: url }).eq('id', userId).select('id').single();
  if (saved.error && avatarCleanupOnFailedSave(previous)) await bucket.remove([avatarPath(userId)]);
  check(saved);
  return url;
}

// Clears photo_url first, so a failed delete never leaves a broken link.
export async function removeAvatar(userId: string): Promise<void> {
  check(await getSupabase().from('tutors').update({ photo_url: null }).eq('id', userId));
  check(await getSupabase().storage.from(AVATARS).remove([avatarPath(userId)]));
}

// Deletes the signed-in user on the server; tutors should drop the avatar
// first (storage rows cannot be removed from SQL).
export async function deleteMyAccount(userId: string, isTutor: boolean): Promise<void> {
  if (isTutor) {
    try {
      await removeAvatar(userId);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (!/not found|object not found/i.test(message)) throw e;
    }
  }
  const { error } = await getSupabase().rpc('delete_my_account');
  if (error) throw new Error(error.message);
}

// Pending or confirmed lessons of these profiles that have not started (RLS-readable).
export async function countUpcomingLessons(profileIds: string[]): Promise<number> {
  if (profileIds.length === 0) return 0;
  const { count, error } = await getSupabase()
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .in('student_profile_id', profileIds)
    .in('status', ['pending', 'confirmed'])
    .gt('starts_at', new Date().toISOString());
  if (error) throw new Error(error.message);
  return count ?? 0;
}

const PAGE_SIZE = 1000;


const LOCALITY_COLUMNS = 'id, name_he, district, population, lat, lng';
let localitiesRequest: Promise<Locality[]> | null = null;
let localitiesLoaded: Locality[] | null = null;

// The full CBS list (about 1,300 rows), loaded once per session and kept in
// memory for autocomplete and the coverage preview. Pages because PostgREST
// caps rows per request; a failed load is retried on the next call.
export function fetchLocalities(): Promise<Locality[]> {
  localitiesRequest ??= (async () => {
    const all = await fetchAll<Locality>(async (offset, wantCount) => {
      const res = await getSupabase()
        .from('localities')
        .select(LOCALITY_COLUMNS, wantCount ? { count: 'exact' } : undefined)
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1)
        .returns<Locality[]>();
      const rows = check(res);
      return { rows, total: wantCount ? (res.count ?? null) : null };
    });
    localitiesLoaded = all;
    return all;
  })().catch((e: unknown) => {
    localitiesRequest = null;
    throw e;
  });
  return localitiesRequest;
}

// One locality, from the cached list when it is already loaded.
export async function getLocality(id: number): Promise<Locality | null> {
  if (localitiesLoaded) return localitiesLoaded.find((l) => l.id === id) ?? null;
  return check(
    await getSupabase().from('localities').select(LOCALITY_COLUMNS).eq('id', id).maybeSingle<Locality>(),
  );
}

// Filters on the server and pages until an empty page (see listBookings);
// id breaks created_at ties so the order is stable across pages. `ids`
// restricts the result to those tutors (e.g. the ones available on a day).
export async function listApprovedTutors(
  filters: TutorFilters,
  signal: AbortSignal,
  ids?: string[],
): Promise<Tutor[]> {
  if (ids?.length === 0) return [];
  const clauses = tutorQueryFilters(filters);
  return fetchAll<Tutor>(async (offset, wantCount) => {
    signal.throwIfAborted();
    let query = getSupabase()
      .from('tutors')
      .select(TUTOR_CARD_COLUMNS, wantCount ? { count: 'exact' } : undefined)
      .eq('status', 'approved');
    for (const f of clauses) query = 'or' in f ? query.or(f.or) : query.filter(f.column, f.operator, f.value);
    if (ids) query = query.in('id', ids);
    const res = await query
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1)
      .abortSignal(signal)
      .returns<Tutor[]>();
    const rows = check(res);
    return { rows, total: wantCount ? (res.count ?? null) : null };
  });
}

// Pages until an empty page, so a server row cap below PAGE_SIZE cannot truncate
// the list; id breaks starts_at ties to keep the order stable across pages.
export async function listBookings(filter: { studentProfileId?: string; tutorId?: string }): Promise<Booking[]> {
  return fetchAll<Booking>(async (offset, wantCount) => {
    let query = getSupabase()
      .from('bookings')
      .select(BOOKING_COLUMNS, wantCount ? { count: 'exact' } : undefined);
    if (filter.studentProfileId) query = query.eq('student_profile_id', filter.studentProfileId);
    if (filter.tutorId) query = query.eq('tutor_id', filter.tutorId);
    const res = await query
      .order('starts_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)
      .returns<Booking[]>();
    const rows = check(res);
    return { rows, total: wantCount ? (res.count ?? null) : null };
  });
}

// One booking, if the caller may see it (its family, its tutor or an admin).
export async function getBooking(id: string): Promise<Booking | null> {
  return check(await getSupabase().from('bookings').select(BOOKING_COLUMNS).eq('id', id).maybeSingle<Booking>());
}

export async function setBookingStatus(id: string, status: BookingStatus): Promise<void> {
  check(await getSupabase().rpc('set_booking_status', { p_booking: id, p_status: status }));
  if (shouldSyncBookingStatus(status)) void syncGoogleCalendarBooking(id).catch(() => {});
}

// Only the booking's tutor, on a confirmed booking. Null clears the mark.
// Cash and no-show are accepted only after the lesson has ended.
export async function setBookingPaid(id: string, mark: LessonMark | null): Promise<void> {
  check(await getSupabase().rpc('set_booking_paid', { p_booking: id, p_paid_via: mark }));
}

export type BookingMark = { booking_id: string; mark: LessonMark };

// The tutor's private marks on app bookings (migration 0061).
// Every private mark. Paged: the month summary adds them up, and a row cap would
// drop paid lessons out of the shekel total.
export async function listBookingMarks(tutorId: string): Promise<BookingMark[]> {
  return fetchAll<BookingMark>(async (offset, wantCount) => {
    const res = await getSupabase()
      .from('booking_lesson_marks')
      .select('booking_id, mark', wantCount ? { count: 'exact' } : undefined)
      .eq('tutor_id', tutorId)
      .order('booking_id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    return { rows: check<BookingMark[]>(res), total: wantCount ? (res.count ?? null) : null };
  });
}

// Calendar -------------------------------------------------------------------

export type Calendar = { lessonTypes: LessonType[]; rules: AvailabilityRule[]; timeOff: TimeOff[] };

const LESSON_TYPE_COLUMNS = 'id, tutor_id, name, minutes, price_ils, package_sessions, package_price_ils';

export async function getCalendar(tutorId: string): Promise<Calendar> {
  const db = getSupabase();
  const [lessonTypes, rules, timeOff] = await Promise.all([
    db
      .from('lesson_types')
      .select(LESSON_TYPE_COLUMNS)
      .eq('tutor_id', tutorId)
      .order('minutes')
      .order('id')
      .returns<LessonType[]>(),
    db
      .from('availability_rules')
      .select('id, tutor_id, weekday, start_min, end_min')
      .eq('tutor_id', tutorId)
      .order('weekday')
      .order('start_min')
      .returns<AvailabilityRule[]>(),
    db
      .from('time_off')
      .select('id, tutor_id, first_day, last_day')
      .eq('tutor_id', tutorId)
      .order('first_day')
      .returns<TimeOff[]>(),
  ]);
  return { lessonTypes: check(lessonTypes), rules: check(rules), timeOff: check(timeOff) };
}

export async function getLessonType(id: string): Promise<LessonType | null> {
  if (!isUuid(id)) return null;
  return check(
    await getSupabase()
      .from('lesson_types')
      .select(LESSON_TYPE_COLUMNS)
      .eq('id', id)
      .maybeSingle<LessonType>(),
  );
}

export async function addLessonType(input: Omit<LessonType, 'id'>): Promise<void> {
  check(await getSupabase().from('lesson_types').insert(input));
}

export async function updateLessonType(
  id: string,
  patch: Pick<LessonType, 'name' | 'minutes' | 'price_ils' | 'package_sessions' | 'package_price_ils'>,
): Promise<void> {
  check(await getSupabase().from('lesson_types').update(patch).eq('id', id));
}

export async function deleteLessonType(id: string): Promise<void> {
  check(await getSupabase().from('lesson_types').delete().eq('id', id));
}

export async function addRule(input: Omit<AvailabilityRule, 'id'>): Promise<void> {
  check(await getSupabase().from('availability_rules').insert(input));
}

export async function updateRule(id: string, patch: Pick<AvailabilityRule, 'weekday' | 'start_min' | 'end_min'>): Promise<void> {
  check(await getSupabase().from('availability_rules').update(patch).eq('id', id));
}

export async function deleteRule(id: string): Promise<void> {
  check(await getSupabase().from('availability_rules').delete().eq('id', id));
}

export async function addTimeOff(input: Omit<TimeOff, 'id'>): Promise<void> {
  check(await getSupabase().from('time_off').insert(input));
}

export async function updateTimeOff(id: string, patch: Pick<TimeOff, 'first_day' | 'last_day'>): Promise<void> {
  check(await getSupabase().from('time_off').update(patch).eq('id', id));
}

export async function deleteTimeOff(id: string): Promise<void> {
  check(await getSupabase().from('time_off').delete().eq('id', id));
}

export async function saveSettings(tutorId: string, settings: TutorSettings): Promise<void> {
  check(await getSupabase().from('tutors').update(settings).eq('id', tutorId));
}

// Blocked ranges of the tutor's active bookings between two instants. Pages
// until an empty page so the API row cap cannot hide busy time; active ranges
// never overlap, so busy_from alone gives a stable order.
export async function getBusy(tutorId: string, from: Date, to: Date): Promise<BusyRange[]> {
  return fetchAll<BusyRange>(async (offset, wantCount) => {
    const res = await getSupabase()
      .rpc(
        'tutor_busy',
        { p_tutor: tutorId, p_from: from.toISOString(), p_to: to.toISOString() },
        wantCount ? { count: 'exact' } : undefined,
      )
      .order('busy_from', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    const page = check<{ busy_from: string; busy_to: string }[]>(res);
    return {
      rows: page.map((r) => ({ start: r.busy_from, end: r.busy_to })),
      total: wantCount ? (res.count ?? null) : null,
    };
  });
}

// Without studentProfileId the server picks the caller's only profile.
// 23P01 is the exclusion constraint. Keep its name in the message so the UI
// can tell a taken hour from any other failure. The constraint text usually
// already includes it; a gateway that only sends the code still maps.
function bookingCallError(error: { message: string; code?: string }): Error {
  if (error.code === '23P01' && !/bookings_no_overlap/.test(error.message)) {
    return new Error(`bookings_no_overlap: ${error.message}`);
  }
  return new Error(error.message);
}

export async function bookSlot(
  lessonTypeId: string,
  startsAt: string,
  note: string,
  studentProfileId?: string,
): Promise<BookingResult> {
  const { data, error } = await getSupabase()
    .rpc('book_slot', {
      p_lesson_type: lessonTypeId,
      p_starts_at: startsAt,
      p_note: note.trim(),
      p_student: studentProfileId ?? null,
    })
    .single<BookingResult>();
  if (error) throw bookingCallError(error);
  return data as BookingResult;
}

export async function rescheduleBooking(bookingId: string, startsAt: string): Promise<BookingResult> {
  const { data, error } = await getSupabase()
    .rpc('reschedule_booking', { p_booking: bookingId, p_starts_at: startsAt })
    .single<BookingResult>();
  if (error) throw bookingCallError(error);
  const result = data as BookingResult;
  // The old row is cancelled and a new one takes its place. Delete first, then
  // create, and never block the move on the calendar.
  void (async () => {
    try {
      await syncGoogleCalendarBooking(bookingId);
    } catch {
      // The lesson is already moved.
    }
    try {
      await syncGoogleCalendarBooking(result.booking_id);
    } catch {
      // The lesson is already moved.
    }
  })();
  return result;
}

export function googleCalendarAuthUrl(): string {
  return `${SUPABASE_URL}/functions/v1/google-calendar-auth`;
}

export type GoogleCalendarStatus = {
  connected: boolean;
  google_email: string | null;
  connected_at: string | null;
};

export async function getGoogleCalendarStatus(): Promise<GoogleCalendarStatus> {
  const row = check(
    await getSupabase().rpc('my_google_calendar_status').maybeSingle<GoogleCalendarStatus>(),
  );
  return {
    connected: row?.connected === true,
    google_email: row?.google_email ?? null,
    connected_at: row?.connected_at ?? null,
  };
}

export async function googleCalendarConnectForm(): Promise<{ action: string; accessToken: string }> {
  const { data, error } = await getSupabase().auth.getSession();
  if (error || !data.session) throw new Error('not signed in');
  return { action: googleCalendarAuthUrl(), accessToken: data.session.access_token };
}

export async function disconnectGoogleCalendar(): Promise<void> {
  const { data, error } = await getSupabase().auth.getSession();
  if (error || !data.session) throw new Error('not signed in');
  const res = await fetch(googleCalendarAuthUrl(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'disconnect' }),
  });
  if (!res.ok) throw new Error('disconnect failed');
}

// Fire-and-forget from confirm, cancel, and reschedule. A missing function or
// a Google error must not undo the booking change.
export async function syncGoogleCalendarBooking(bookingId: string): Promise<void> {
  const { error } = await getSupabase().functions.invoke('google-calendar-sync', {
    body: { booking_id: bookingId },
  });
  if (error) throw new Error('calendar sync failed');
}

// IDs of approved tutors with at least one free slot on the day ("YYYY-MM-DD").
export async function availableOn(day: string, signal: AbortSignal): Promise<string[]> {
  return check<string[]>(await getSupabase().rpc('tutors_available_on', { p_day: day }).abortSignal(signal));
}

// Tutors with a free slot in the next 7 Israel days ("פנוי השבוע").
export async function availableThisWeek(signal: AbortSignal): Promise<string[]> {
  return check<string[]>(await getSupabase().rpc('tutors_available_week').abortSignal(signal));
}

// Reviews ----------------------------------------------------------------------

export async function listReviews(tutorId: string): Promise<Review[]> {
  return check(
    await getSupabase()
      .from('reviews')
      .select('id, rating, body, created_at, updated_at, student_first_name')
      .eq('tutor_id', tutorId)
      .order('created_at', { ascending: false })
      .returns<Review[]>(),
  );
}

// The reviews of every student profile the caller can access.
export async function listMyReviews(): Promise<MyReview[]> {
  return check<MyReview[]>(await getSupabase().rpc('my_reviews'));
}

// Creates the profile's review of the tutor, or edits it; returns its id.
export async function upsertReview(input: {
  studentProfileId: string;
  tutorId: string;
  rating: number;
  body: string;
}): Promise<string> {
  return check<string>(
    await getSupabase().rpc('upsert_review', {
      p_student: input.studentProfileId,
      p_tutor: input.tutorId,
      p_rating: input.rating,
      p_body: input.body.trim(),
    }),
  );
}

// Admins only (RLS).
export async function deleteReview(id: string): Promise<void> {
  check(await getSupabase().from('reviews').delete().eq('id', id));
}

let tutorStatsRequest: Promise<TutorStats[]> | null = null;

// Public aggregates of every approved tutor for the search sort. They do not
// depend on the search query, so they load once per session like
// fetchLocalities; a failed load is retried on the next call. Pages like
// getBusy; tutor_id gives a stable order.
export function listTutorStats(): Promise<TutorStats[]> {
  tutorStatsRequest ??= fetchAll<TutorStats>(async (offset, wantCount) => {
    const res = await getSupabase()
      .rpc('tutor_stats', {}, wantCount ? { count: 'exact' } : undefined)
      .order('tutor_id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    return { rows: check<TutorStats[]>(res), total: wantCount ? (res.count ?? null) : null };
  }).catch((e: unknown) => {
    tutorStatsRequest = null;
    throw e;
  });
  return tutorStatsRequest;
}

// Favorites ----------------------------------------------------------------------

// Saved tutor ids for one student profile. RLS allows every profile the caller can access.
export async function listFavoriteIds(studentProfileId: string): Promise<string[]> {
  const rows = check(
    await getSupabase()
      .from('favorites')
      .select('tutor_id')
      .eq('student_profile_id', studentProfileId)
      .returns<{ tutor_id: string }[]>(),
  );
  return rows.map((r) => r.tutor_id);
}

// Saved tutors for one profile, newest first. The inner join with the status filter drops
// tutors that are no longer approved.
export async function listFavoriteTutors(studentProfileId: string): Promise<Tutor[]> {
  const rows = check(
    await getSupabase()
      .from('favorites')
      .select(`created_at, tutors!inner(${TUTOR_CARD_COLUMNS})`)
      .eq('student_profile_id', studentProfileId)
      .eq('tutors.status', 'approved')
      .order('created_at', { ascending: false })
      .returns<{ created_at: string; tutors: Tutor }[]>(),
  );
  return rows.map((r) => r.tutors);
}

// Saving twice is not an error: a duplicate (23505) means it is already saved.
export async function addFavorite(studentProfileId: string, tutorId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('favorites')
    .insert({ student_profile_id: studentProfileId, tutor_id: tutorId });
  if (error && error.code !== '23505') throw new Error(error.message);
}

export async function removeFavorite(studentProfileId: string, tutorId: string): Promise<void> {
  check(
    await getSupabase()
      .from('favorites')
      .delete()
      .eq('student_profile_id', studentProfileId)
      .eq('tutor_id', tutorId),
  );
}

// Tutor alerts (new approved tutors matching saved filters, per login) -----

export type TutorAlert = {
  id: string;
  domain: TutorFilters['domain'] | null;
  subjects: string[] | null;
  levels: string[] | null;
  locality: number | null;
  mode: TeachingMode | null;
  modes: TeachingMode[] | null;
  max_price: number | null;
  active: boolean;
  created_at: string;
};

const TUTOR_ALERT_COLUMNS = 'id, domain, subjects, levels, locality, mode, modes, max_price, active, created_at';

export type TutorAlertInsert = {
  domain?: TutorFilters['domain'];
  subjects?: string[];
  levels?: string[];
  locality?: number;
  mode?: TeachingMode;
  modes?: TeachingMode[];
  max_price?: number;
};

export async function listTutorAlerts(): Promise<TutorAlert[]> {
  return check(
    await getSupabase()
      .from('tutor_alerts')
      .select(TUTOR_ALERT_COLUMNS)
      .order('created_at', { ascending: false })
      .returns<TutorAlert[]>(),
  );
}

export async function createTutorAlert(payload: TutorAlertInsert): Promise<void> {
  const { error } = await getSupabase().from('tutor_alerts').insert(payload);
  if (error) {
    if (error.code === '22023') throw new Error('alert_limit');
    throw new Error(error.message);
  }
}

export async function deleteTutorAlert(id: string): Promise<void> {
  check(await getSupabase().from('tutor_alerts').delete().eq('id', id));
}

export async function listPendingTutors(): Promise<Tutor[]> {
  return listTutorsByStatus(['pending']);
}

export async function listTutorsByStatus(statuses: TutorStatus[]): Promise<Tutor[]> {
  if (statuses.length === 0) return [];
  return check(
    await getSupabase()
      .from('tutors')
      .select(TUTOR_COLUMNS)
      .in('status', statuses)
      .order('created_at', { ascending: true })
      .returns<Tutor[]>(),
  );
}

const ADMIN_UPCOMING_BOOKINGS_LIMIT = 50;

// Upcoming pending/confirmed lessons, newest first; admin RLS sees every row
// except lessons of is_test tutors (migration 0078).
export async function listAdminUpcomingBookings(): Promise<Booking[]> {
  return check(
    await getSupabase()
      .from('bookings')
      .select(BOOKING_COLUMNS)
      .in('status', ['pending', 'confirmed'])
      .gt('starts_at', new Date().toISOString())
      .order('starts_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(ADMIN_UPCOMING_BOOKINGS_LIMIT)
      .returns<Booking[]>(),
  );
}

export async function listTutorReadiness(
  tutorIds: string[],
): Promise<Record<string, { lessonTypes: boolean; hours: boolean }>> {
  if (tutorIds.length === 0) return {};
  const db = getSupabase();
  const [lessonTypeRows, ruleRows] = await Promise.all([
    db.from('lesson_types').select('tutor_id').in('tutor_id', tutorIds).returns<{ tutor_id: string }[]>(),
    db.from('availability_rules').select('tutor_id').in('tutor_id', tutorIds).returns<{ tutor_id: string }[]>(),
  ]);
  const withLessonTypes = new Set(check(lessonTypeRows).map((r) => r.tutor_id));
  const withHours = new Set(check(ruleRows).map((r) => r.tutor_id));
  const out: Record<string, { lessonTypes: boolean; hours: boolean }> = {};
  for (const id of tutorIds) {
    out[id] = { lessonTypes: withLessonTypes.has(id), hours: withHours.has(id) };
  }
  return out;
}

export async function adminSetTutorStatus(
  tutorId: string,
  status: TutorStatus,
  rejectionReason?: string | null,
): Promise<void> {
  const { error } = await getSupabase().rpc('admin_set_tutor_status', {
    p_tutor_id: tutorId,
    p_status: status,
    p_rejection_reason: rejectionReason ?? null,
  });
  if (error) {
    if (error.code === '23514' && error.message.includes('lesson types')) {
      throw new Error('tutor has no lesson types');
    }
    if (error.code === '22023' && error.message.includes('rejection reason')) {
      throw new Error('rejection reason too long');
    }
    throw new Error(error.message);
  }
}

export async function getTutorRejectionReason(tutorId: string): Promise<string | null> {
  const row = check(
    await getSupabase()
      .from('tutor_rejection_reasons')
      .select('reason')
      .eq('tutor_id', tutorId)
      .maybeSingle<{ reason: string }>(),
  );
  return row?.reason ?? null;
}

// Family -----------------------------------------------------------------------

export type FamilyRole = 'parent' | 'child';

export type StudentProfile = { id: string; family_id: string; name: string };

export type FamilyMember = {
  user_id: string;
  family_id: string;
  role: FamilyRole;
  student_profile_id: string | null;
  name: string;
};

// What RLS lets the caller see: a parent gets every profile and member, a
// child its own profile, itself and the parents.
export type Family = { me: FamilyMember | null; profiles: StudentProfile[]; members: FamilyMember[] };

export type InvitePreview = InvitePeekRow;

export async function getMyFamily(userId: string): Promise<Family> {
  const db = getSupabase();
  const [profiles, members] = await Promise.all([
    db
      .from('student_profiles')
      .select('id, family_id, name')
      .order('created_at')
      .order('id')
      .returns<StudentProfile[]>(),
    db
      .from('family_members')
      .select('user_id, family_id, role, student_profile_id, name')
      .order('created_at')
      .order('user_id')
      .returns<FamilyMember[]>(),
  ]);
  const all = check(members);
  return { me: all.find((m) => m.user_id === userId) ?? null, profiles: check(profiles), members: all };
}

export async function addStudent(familyId: string, name: string): Promise<void> {
  check(await getSupabase().from('student_profiles').insert({ family_id: familyId, name: name.trim() }));
}

export async function renameStudent(id: string, name: string): Promise<void> {
  check(await getSupabase().from('student_profiles').update({ name: name.trim() }).eq('id', id));
}

export async function setMyName(userId: string, name: string): Promise<void> {
  check(await getSupabase().from('family_members').update({ name: name.trim() }).eq('user_id', userId));
}

// Returns the invite token; only its hash is stored.
export async function createInvite(input: {
  kind: FamilyRole;
  studentProfileId?: string;
  newStudentName?: string;
  inviterIsChild?: boolean;
}): Promise<string> {
  return check<string>(
    await getSupabase().rpc('create_family_invite', {
      p_kind: input.kind,
      p_student: input.studentProfileId ?? null,
      p_new_student_name: input.newStudentName?.trim() || null,
      p_inviter_is_child: input.inviterIsChild ?? false,
    }),
  );
}

export async function peekInvite(token: string): Promise<InvitePreview | null> {
  const { data, error } = await getSupabase()
    .rpc('peek_family_invite', { p_token: token })
    .maybeSingle<InvitePreview>();
  return invitePeekFromRpc(data, error);
}

// Returns the joined family's id.
export async function acceptInvite(token: string, name: string): Promise<string> {
  return check<string>(await getSupabase().rpc('accept_family_invite', { p_token: token, p_name: name.trim() }));
}

// The caller moves to a family of its own (with its profile if it is a child).
export async function leaveFamily(): Promise<void> {
  const { error } = await getSupabase().rpc('leave_family');
  if (error) throw new Error(error.message);
}

// Moves another login of the caller's family to a family of its own.
export async function removeFamilyMember(userId: string): Promise<void> {
  const { error } = await getSupabase().rpc('remove_family_member', { p_user: userId });
  if (error) throw new Error(error.message);
}

export type ContactRequest = {
  category: ContactCategory;
  message: string;
  replyEmail: string;
  // Honeypot: empty unless a bot filled it.
  website: string;
  // Time since the form opened (not a clock time, so a wrong device clock is harmless).
  elapsedMs: number;
};

// Sends the /contact form through the `contact` Edge Function. Returns null when
// the mail was delivered, 'queued' when saved but mail failed, else an error
// code for contactErrorText.
export async function sendContactMessage(input: ContactRequest): Promise<string | null> {
  const { data, error } = await getSupabase().functions.invoke('contact', { body: input });
  if (!error) {
    if (
      data
      && typeof data === 'object'
      && (data as { delivered?: boolean }).delivered === false
    ) {
      return 'queued';
    }
    return null;
  }
  if (error instanceof FunctionsFetchError) return 'network';
  if (error instanceof FunctionsHttpError) {
    const body = await (error.context as Response).json().catch(() => null);
    return typeof body?.error === 'string' ? body.error : 'server';
  }
  return 'server';
}

// Turns off one tutor-alert subscription by its unsubscribe token (signed-out OK).
export async function unsubscribeTutorAlert(token: string): Promise<string | null> {
  const trimmed = token.trim();
  if (!trimmed) return 'server';
  const { error } = await getSupabase().functions.invoke('unsubscribe-tutor-alert', {
    method: 'POST',
    body: { token: trimmed },
  });
  if (!error) return null;
  if (error instanceof FunctionsFetchError) return 'network';
  return 'server';
}

// Regular students (migration 0052): private to the tutor ----------------------

const TUTOR_STUDENT_COLUMNS =
  'id, tutor_id, name, phone, parent_name, parent_phone, active, created_at, punch_size, punch_remaining';
const SERIES_COLUMNS = 'id, tutor_id, tutor_student_id, weekday, start_min, minutes, lesson_type_id, first_day, last_day';
const ENTRY_COLUMNS = 'id, series_id, occurrence_day, cancelled, moved_to, note';

export async function listTutorStudents(tutorId: string): Promise<TutorStudent[]> {
  return check(
    await getSupabase()
      .from('tutor_students')
      .select(TUTOR_STUDENT_COLUMNS)
      .eq('tutor_id', tutorId)
      .order('name')
      .order('id')
      .returns<TutorStudent[]>(),
  );
}

export async function getTutorStudent(id: string): Promise<TutorStudent | null> {
  if (!isUuid(id)) return null;
  return check(
    await getSupabase().from('tutor_students').select(TUTOR_STUDENT_COLUMNS).eq('id', id).maybeSingle<TutorStudent>(),
  );
}

export async function addTutorStudent(tutorId: string, fields: TutorStudentFields): Promise<void> {
  check(await getSupabase().from('tutor_students').insert({ tutor_id: tutorId, ...fields }));
}

export async function updateTutorStudent(
  id: string,
  patch: Partial<TutorStudentFields> | { active: boolean },
): Promise<void> {
  check(await getSupabase().from('tutor_students').update(patch).eq('id', id));
}

export async function deleteTutorStudent(id: string): Promise<void> {
  check(await getSupabase().from('tutor_students').delete().eq('id', id));
}

export type PunchOp = 'open' | 'up' | 'down' | 'renew' | 'close';

// Opens, steps, renews or removes the student's punch card. There is no
// direct update grant on the columns, and attendance does not call this.
export async function setStudentPunch(studentId: string, op: PunchOp, size: number | null = null): Promise<void> {
  check(await getSupabase().rpc('set_student_punch', { p_student: studentId, p_op: op, p_size: size }));
}

// The tutor's series, or one student's.
export async function listLessonSeries(filter: { tutorId: string; studentId?: string }): Promise<LessonSeries[]> {
  let query = getSupabase().from('tutor_lesson_series').select(SERIES_COLUMNS).eq('tutor_id', filter.tutorId);
  if (filter.studentId) query = query.eq('tutor_student_id', filter.studentId);
  return check(await query.order('first_day').order('id').returns<LessonSeries[]>());
}

// Every entry of the tutor's series (or of the given ones), paged.
export type LessonMarkRow = { series_id: string; occurrence_day: string; mark: LessonMark };

// Private marks on regular lessons. An empty series list reads nothing.
export async function listLessonMarks(seriesIds: string[]): Promise<LessonMarkRow[]> {
  if (seriesIds.length === 0) return [];
  return fetchAll<LessonMarkRow>(async (offset, wantCount) => {
    const res = await getSupabase()
      .from('tutor_lesson_marks')
      .select('series_id, occurrence_day, mark', wantCount ? { count: 'exact' } : undefined)
      .in('series_id', seriesIds)
      .order('series_id', { ascending: true })
      .order('occurrence_day', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    return { rows: check<LessonMarkRow[]>(res), total: wantCount ? (res.count ?? null) : null };
  });
}

// Marks one past regular lesson, or clears it. The lesson must already have ended.
export async function setLessonMark(seriesId: string, day: string, mark: LessonMark | null): Promise<void> {
  check(await getSupabase().rpc('set_lesson_mark', { p_series: seriesId, p_day: day, p_mark: mark }));
}

export async function listLessonEntries(filter: { tutorId: string; seriesIds?: string[] }): Promise<LessonEntry[]> {
  if (filter.seriesIds?.length === 0) return [];
  return fetchAll<LessonEntry>(async (offset, wantCount) => {
    let query = getSupabase()
      .from('tutor_lesson_entries')
      .select(ENTRY_COLUMNS, wantCount ? { count: 'exact' } : undefined)
      .eq('tutor_id', filter.tutorId);
    if (filter.seriesIds) query = query.in('series_id', filter.seriesIds);
    const res = await query.order('id').range(offset, offset + PAGE_SIZE - 1);
    return { rows: check<LessonEntry[]>(res), total: wantCount ? (res.count ?? null) : null };
  });
}

export type SeriesInput = {
  id: string | null;
  studentId: string;
  weekday: number;
  startMin: number;
  minutes: number;
  lessonTypeId: string | null;
  firstDay: string;
};

export async function saveLessonSeries(input: SeriesInput): Promise<string> {
  return check<string>(
    await getSupabase().rpc('save_lesson_series', {
      p_id: input.id,
      p_student: input.studentId,
      p_weekday: input.weekday,
      p_start_min: input.startMin,
      p_minutes: input.minutes,
      p_lesson_type: input.lessonTypeId,
      p_first_day: input.firstDay,
    }),
  );
}

export async function endLessonSeries(id: string, lastDay: string): Promise<void> {
  check(await getSupabase().rpc('end_lesson_series', { p_id: id, p_last_day: lastDay }));
}

// Cancels one occurrence, moves it (movedTo), or restores it (neither).
export async function setSeriesOccurrence(
  seriesId: string,
  day: string,
  change: { cancelled: boolean; movedTo: string | null },
): Promise<void> {
  check(
    await getSupabase().rpc('set_series_occurrence', {
      p_series: seriesId,
      p_day: day,
      p_cancelled: change.cancelled,
      p_moved_to: change.movedTo,
    }),
  );
}

// The note of one occurrence: update its entry, or create one. A concurrent
// create (unique violation) falls back to the update.
export async function saveLessonNote(tutorId: string, seriesId: string, day: string, note: string): Promise<void> {
  const db = getSupabase();
  const update = () =>
    db.from('tutor_lesson_entries').update({ note }).eq('series_id', seriesId).eq('occurrence_day', day).select('id');
  const updated = check(await update());
  if (updated.length > 0) return;
  const inserted = await db
    .from('tutor_lesson_entries')
    .insert({ tutor_id: tutorId, series_id: seriesId, occurrence_day: day, note });
  if (inserted.error?.code === '23505') {
    check(await update());
    return;
  }
  check(inserted);
}

// Reports and blocks ----------------------------------------------------------

export type ContentReport = {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportReason;
  details: string;
  status: 'open' | 'handled';
  created_at: string;
  handled_at: string | null;
  handled_by: string | null;
};

export type UserBlock = {
  id: string;
  blocked_id: string | null;
  label: string;
  created_at: string;
};

const REPORT_COLUMNS =
  'id, reporter_id, target_type, target_id, reason, details, status, created_at, handled_at, handled_by';

async function requireUserId(): Promise<string> {
  const { data } = await getSupabase().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('not signed in');
  return id;
}

function asRelation(value: string): BlockRelation {
  if (value === 'blocked' || value === 'blocked_by' || value === 'both' || value === 'none') return value;
  return 'none';
}

export async function submitReport(input: {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  details: string;
}): Promise<void> {
  if (!isReportTargetType(input.targetType) || !isReportReason(input.reason)) {
    throw new Error('invalid report');
  }
  const invalid = validateReportDetails(input.details);
  if (invalid) throw new Error(invalid);
  const reporterId = await requireUserId();
  check(
    await getSupabase().from('content_reports').insert({
      reporter_id: reporterId,
      target_type: input.targetType,
      target_id: input.targetId,
      reason: input.reason,
      details: input.details.trim(),
    }),
  );
}

export async function listOpenReports(): Promise<ContentReport[]> {
  return check(
    await getSupabase()
      .from('content_reports')
      .select(REPORT_COLUMNS)
      .eq('status', 'open')
      .order('created_at', { ascending: true })
      .returns<ContentReport[]>(),
  );
}

export async function markReportHandled(id: string): Promise<void> {
  const handledBy = await requireUserId();
  const rows = check(
    await getSupabase()
      .from('content_reports')
      .update({ status: 'handled', handled_at: new Date().toISOString(), handled_by: handledBy })
      .eq('id', id)
      .eq('status', 'open')
      .select('id')
      .returns<{ id: string }[]>(),
  );
  if (rows.length === 0) throw new Error('not updated');
}

// Own blocks with an opaque id. blocked_id is set only for a tutor the caller can see.
export async function listBlockedUsers(): Promise<UserBlock[]> {
  return check<UserBlock[]>(await getSupabase().rpc('my_blocks'));
}

export async function listBlockedIds(): Promise<string[]> {
  return blockedUserIds(await listBlockedUsers());
}

export async function listBlockerIds(): Promise<string[]> {
  return check<string[]>(await getSupabase().rpc('users_who_blocked_me'));
}

export async function blockRelation(userId: string): Promise<BlockRelation> {
  return asRelation(check<string>(await getSupabase().rpc('block_relation', { p_other: userId })));
}

export async function listHiddenReviewIds(tutorId: string): Promise<string[]> {
  return check<string[]>(await getSupabase().rpc('hidden_review_ids', { p_tutor: tutorId }));
}

export async function blockUser(userId: string, label: string): Promise<void> {
  const blockerId = await requireUserId();
  const { error } = await getSupabase().from('user_blocks').insert({
    blocker_id: blockerId,
    blocked_id: userId,
    label: label.trim().slice(0, 80),
  });
  if (error && error.code !== '23505') throw new Error(error.message);
}

export async function removeBlock(blockId: string): Promise<void> {
  check(await getSupabase().from('user_blocks').delete().eq('id', blockId));
}

export async function unblockUser(userId: string): Promise<void> {
  const row = (await listBlockedUsers()).find((block) => block.blocked_id === userId);
  if (!row) throw new Error('block not found');
  await removeBlock(row.id);
}

export async function blockReviewAuthor(reviewId: string): Promise<void> {
  check(await getSupabase().rpc('block_review_author', { p_review: reviewId }));
}

export async function blockBookingCounterparty(bookingId: string): Promise<void> {
  check(await getSupabase().rpc('block_booking_counterparty', { p_booking: bookingId }));
}
