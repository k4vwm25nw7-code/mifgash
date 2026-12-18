import { Icon } from '@/components/Icon';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, type TextStyle, View } from 'react-native';

import { BecomeTutorCard } from '@/components/BecomeTutorCard';
import { LessonReminderOffer } from '@/components/LessonReminderOffer';
import { ShareProfileCard } from '@/components/ShareProfileCard';
import { Button } from '@/components/Button';
import { CodeStep, useCountdown } from '@/components/CodeStep';
import { Field } from '@/components/Field';
import { LegalLinks } from '@/components/LegalPage';
import { LoginForm } from '@/components/LoginForm';
import { ScreenShell } from '@/components/ScreenShell';
import { InAppNotices } from '@/components/InAppNotices';
import { FilterSheet, type BrowseQuery } from '@/components/FilterSheet';
import { Section } from '@/components/Section';
import { Skeleton, useShimmer } from '@/components/Skeleton';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import { createTutorAlert, deleteTutorAlert, disconnectGoogleCalendar, fetchLocalities, getCalendar, getGoogleCalendarStatus, getTutor, getWeeklyDigestOptIn, getWhatsappOptIn, googleCalendarConnectForm, listBlockedUsers, listTutorAlerts, removeBlock, setWeeklyDigestOptIn, setWhatsappOptIn, subscribeWhatsappConsent, type TutorAlert, type UserBlock } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { isEmail, isSixDigitCode, otpErrorMessage, RESEND_SECONDS } from '@/lib/authFlow';
import { accountDisplayName, accountLabel, formatIsraeliPhone, hiddenFromSearch, normalizeIsraeliPhone, shareMessage, shareProfileLinkHint, shortTutorUrl, tutorDomains, type Locality, type Tutor } from '@/lib/domain';
import { useAccount } from '@/lib/account';
import { addContact, verifyAddContact, type Channel } from '@/lib/otp';
import { navItems, type NavLink } from '@/lib/nav';
import { GCAL_COPY, gcalBannerText, gcalCardState, gcalQueryFeedback, type CalendarAudience, type GcalBanner } from '@/lib/googleCalendar';
import { ALERT_LIMIT_MESSAGE, alertSummary, browseQueryToAlertPayload } from '@/lib/tutorAlerts';
import { useToday } from '@/lib/useToday';
import { formatDate } from '@/lib/format';
import { publicBase, usePublicOrigin } from '@/lib/publicUrl';

// Placeholder rows shaped like the account card's rows.
function SkeletonRows({ count }: { count: number }) {
  const shimmer = useShimmer();
  return Array.from({ length: count }, (_, i) => (
    <View key={i} style={styles.row}>
      <Skeleton shimmer={shimmer} style={styles.skeletonLabel} />
    </View>
  ));
}

// Adds an optional email to the signed-in login, or a phone (verified by SMS)
// to a login that has none yet. Neither is ever merged with another login.
function AddContactSection({ channel, embedded }: { channel: Channel; embedded?: boolean }) {
  const isPhone = channel === 'phone';
  const [value, setValue] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [wait, startWait] = useCountdown();
  const title = isPhone ? 'הוספת מספר טלפון' : 'הוספת מייל';

  async function send(to: string) {
    setError(null);
    setBusy(true);
    try {
      await addContact(channel, to);
      setPending(to);
      setCode('');
      startWait(RESEND_SECONDS);
    } catch (e) {
      setError(otpErrorMessage(e, 'send'));
    } finally {
      setBusy(false);
    }
  }

  async function requestCode() {
    if (isPhone) {
      const normalized = normalizeIsraeliPhone(value.trim());
      if ('error' in normalized) {
        setError(normalized.error);
        return;
      }
      await send(normalized.phone);
      return;
    }
    const email = value.trim();
    if (!isEmail(email)) {
      setError('יש להזין כתובת מייל תקינה');
      return;
    }
    await send(email);
  }

  async function confirmCode() {
    if (!pending) return;
    if (!isSixDigitCode(code)) {
      setError(`יש להזין את 6 הספרות ${isPhone ? 'מה-SMS' : 'מהמייל'}`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await verifyAddContact(channel, pending, code);
    } catch (e) {
      setError(otpErrorMessage(e, 'verify'));
    } finally {
      setBusy(false);
    }
  }

  if (pending) {
    return (
      <CodeStep
        title={title}
        hint={
          isPhone
            ? `שלחנו קוד בן 6 ספרות ב-SMS אל \u2066${formatIsraeliPhone(pending)}\u2069.`
            : `שלחנו קוד בן 6 ספרות אל ${pending}.`
        }
        code={code}
        onChangeCode={setCode}
        error={error}
        busy={busy}
        submitTitle="אימות"
        onSubmit={() => void confirmCode()}
        wait={wait}
        onResend={() => void send(pending)}
        changeTitle={isPhone ? 'שינוי מספר' : 'שינוי מייל'}
        onChange={() => {
          setPending(null);
          setError(null);
          setCode('');
        }}
      />
    );
  }

  const form = (
    <Section title={isPhone ? title : undefined} embedded={embedded}>
      <Field
        label={isPhone ? 'נייד' : 'מייל'}
        value={value}
        onChangeText={setValue}
        inputMode={isPhone ? 'tel' : 'email'}
        keyboardType={isPhone ? 'phone-pad' : 'email-address'}
        autoCapitalize="none"
        autoComplete={isPhone ? 'tel' : 'email'}
        placeholder={isPhone ? '050-1234567' : 'name@example.com'}
        error={error ?? undefined}
        style={profileFieldLtr}
      />
      <Button title="שליחת קוד" onPress={() => void requestCode()} busy={busy} block />
    </Section>
  );
  if (isPhone) return form;

  return (
    <View style={styles.collapsed}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        aria-expanded={open}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        style={({ pressed }) => [styles.toggleRow, embedded && styles.toggleEmbedded, pressed && styles.rowPressed]}>
        <Text style={styles.label}>{title}</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
      </Pressable>
      {open ? form : null}
    </View>
  );
}

type ShareLink =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error' }
  | { kind: 'ready'; tutor: Tutor; hidden: boolean };

// The public profile link, with the same actions as before it moved here.
// Reloaded on focus so the hint follows approval and calendar changes.
// The hint stays empty for an approved profile that already appears in search.
function TutorShareLink({ userId }: { userId: string }) {
  const [attempt, setAttempt] = useState(0);
  return <TutorShareBody key={attempt} userId={userId} onRetry={() => setAttempt((n) => n + 1)} />;
}

function TutorShareBody({ userId, onRetry }: { userId: string; onRetry: () => void }) {
  const origin = usePublicOrigin();
  const [state, setState] = useState<ShareLink>({ kind: 'loading' });

  const load = useCallback(() => {
    let active = true;
    void (async () => {
      try {
        const tutor = await getTutor(userId);
        if (!active) return;
        if (!tutor) {
          setState({ kind: 'missing' });
          return;
        }
        const calendar = await getCalendar(userId);
        if (!active) return;
        setState({
          kind: 'ready',
          tutor,
          hidden: hiddenFromSearch(tutor.status, {
            lessonTypes: calendar.lessonTypes.length > 0,
            hours: calendar.rules.length > 0,
          }),
        });
      } catch {
        if (!active) return;
        setState((prev) => (prev.kind === 'ready' ? prev : { kind: 'error' }));
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);
  useFocusEffect(load);

  if (state.kind === 'error') {
    return <ErrorState message="לא הצלחנו לטעון את הקישור לפרופיל." onRetry={onRetry} />;
  }
  if (state.kind !== 'ready' || !origin) return null;
  const url = shortTutorUrl(origin, publicBase(), state.tutor.id);
  return (
    <ShareProfileCard
      title="הקישור לפרופיל שלי"
      hint={shareProfileLinkHint(state.tutor.status, state.hidden)}
      url={url}
      message={shareMessage(tutorDomains(state.tutor.subjects)[0], url)}
    />
  );
}

function Row({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      accessibilityRole={danger ? 'button' : 'link'}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
      {danger ? null : <Icon name="chevron-back" size={18} color={colors.muted} />}
    </Pressable>
  );
}

// The profile tab: the sign-in form, or the account with the menu's rows and sign-out.
function TutorAlertsSection() {
  const today = useToday();
  const [alerts, setAlerts] = useState<TutorAlert[] | null>(null);
  const [localities, setLocalities] = useState<Locality[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [query, setQuery] = useState<BrowseQuery>({});
  const [alertBusy, setAlertBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const byId = useCallback(
    (id: number | null) => (id != null ? localities?.find((l) => l.id === id)?.name_he : undefined),
    [localities],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [rows, locs] = await Promise.all([listTutorAlerts(), fetchLocalities()]);
        if (active) {
          setAlerts(rows.filter((a) => a.active));
          setLocalities(locs);
        }
      } catch {
        if (active) setLoadFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = () => {
    setLoadFailed(false);
    setAttempt((n) => n + 1);
  };

  const remove = async (id: string) => {
    setBusyId(id);
    setDeleteError(null);
    try {
      await deleteTutorAlert(id);
      setAlerts((prev) => prev?.filter((a) => a.id !== id) ?? []);
    } catch {
      setDeleteError('לא ניתן למחוק את ההתראה. נסו שוב.');
    } finally {
      setBusyId(null);
    }
  };

  const saveAlert = async () => {
    setAlertBusy(true);
    setCreateError(null);
    try {
      await createTutorAlert(browseQueryToAlertPayload(query));
      setSheetOpen(false);
      setQuery({});
      setAttempt((n) => n + 1);
    } catch (e) {
      setCreateError(
        e instanceof Error && e.message === 'alert_limit' ? ALERT_LIMIT_MESSAGE : 'לא ניתן ליצור את ההתראה. נסו שוב.',
      );
    } finally {
      setAlertBusy(false);
    }
  };

  return (
    <Section
      title="ההתראות שלי"
      action={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="צור התראה"
          onPress={() => setSheetOpen(true)}
          hitSlop={8}
          style={({ pressed }) => [styles.createAlert, pressed && styles.rowPressed]}>
          <Text style={styles.createAlertLabel}>צור</Text>
        </Pressable>
      }>
      {loadFailed ? (
        <ErrorState message="לא ניתן לטעון את ההתראות." onRetry={retry} />
      ) : alerts === null ? (
        <LoadingState label="טוענים התראות">
          <SkeletonRows count={2} />
        </LoadingState>
      ) : alerts.length === 0 ? (
        <EmptyState title="אין התראות שמורות." hint='אפשר ליצור התראה כאן בלחיצה על "צור", או מתוך חיפוש בעלי מקצוע.' />
      ) : (
        <View style={styles.list}>
          {alerts.map((a) => (
            <View key={a.id} style={styles.alertRow}>
              <Text style={styles.label}>{alertSummary(a, byId(a.locality))}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`מחיקת התראה: ${alertSummary(a, byId(a.locality))}`}
                disabled={busyId === a.id}
                onPress={() => void remove(a.id)}
                hitSlop={8}
                style={({ pressed }) => [styles.alertDelete, pressed && styles.rowPressed]}>
                <Text style={styles.danger}>{busyId === a.id ? '…' : 'מחיקה'}</Text>
              </Pressable>
            </View>
          ))}
          {deleteError ? (
            <Text role="alert" style={[styles.danger, styles.alertError]}>
              {deleteError}
            </Text>
          ) : null}
        </View>
      )}
      {createError ? (
        <Text role="alert" style={[styles.danger, styles.alertError]}>
          {createError}
        </Text>
      ) : null}
      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        query={query}
        onChange={setQuery}
        today={today}
        count={null}
        countLoading={false}
        failed={false}
        locality={query.locality !== undefined ? (localities?.find((l) => l.id === query.locality) ?? null) : null}
        onPickLocality={(locality) => setQuery((prev) => ({ ...prev, locality: locality.id }))}
        onClearLocality={() => setQuery((prev) => ({ ...prev, locality: undefined }))}
        onClearAll={() => setQuery({})}
        onSaveAlert={() => void saveAlert()}
        alertBusy={alertBusy}
      />
    </Section>
  );
}

function WhatsappNoticesSection({ userId, embedded }: { userId: string; embedded?: boolean }) {
  const [value, setValue] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const pull = () => {
      getWhatsappOptIn(userId).then(
        (on) => {
          if (active) setValue(on);
        },
        () => {
          if (active) setError('לא ניתן לטעון את ההגדרה. נסו שוב.');
        },
      );
    };
    pull();
    const unsubscribe = subscribeWhatsappConsent(pull);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  const toggle = async () => {
    if (value === null || busy) return;
    const next = !value;
    setBusy(true);
    setError(null);
    try {
      await setWhatsappOptIn(next);
      setValue(next);
    } catch {
      setError('לא ניתן לעדכן את ההגדרה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={embedded ? undefined : "עדכונים"} embedded={embedded}>
      {value === null && !error ? (
        <LoadingState label="טוענים את ההגדרה">
          <SkeletonRows count={1} />
        </LoadingState>
      ) : value === null ? null : (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="קבלת עדכונים בווטסאפ"
          accessibilityState={{ checked: value, disabled: busy }}
          aria-checked={value}
          disabled={busy}
          onPress={() => void toggle()}
          style={({ pressed }) => [styles.alertRow, styles.flush, styles.noticeRow, pressed && styles.rowPressed]}>
          <Text style={styles.label}>קבלת עדכונים בווטסאפ</Text>
          <Text style={[styles.pill, value ? styles.pillOn : styles.pillOff]}>{value ? 'פעיל' : 'כבוי'}</Text>
        </Pressable>
      )}
      {error ? (
        <Text role="alert" style={[styles.danger, styles.alertError]}>
          {error}
        </Text>
      ) : null}
    </Section>
  );
}

function WeeklyDigestSection({ userId, embedded }: { userId: string; embedded?: boolean }) {
  const [value, setValue] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getWeeklyDigestOptIn(userId).then(
      (on) => {
        if (active) setValue(on);
      },
      () => {
        if (active) setError('לא ניתן לטעון את ההגדרה. נסו שוב.');
      },
    );
    return () => {
      active = false;
    };
  }, [userId]);

  const toggle = async () => {
    if (value === null || busy) return;
    const next = !value;
    setBusy(true);
    setError(null);
    try {
      await setWeeklyDigestOptIn(next);
      setValue(next);
    } catch {
      setError('לא ניתן לעדכן את ההגדרה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="סיכום שבועי" embedded={embedded}>
      {value === null && !error ? (
        <LoadingState label="טוענים את ההגדרה">
          <SkeletonRows count={1} />
        </LoadingState>
      ) : value === null ? null : (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="סיכום שבועי"
          accessibilityState={{ checked: value, disabled: busy }}
          aria-checked={value}
          disabled={busy}
          onPress={() => void toggle()}
          style={({ pressed }) => [styles.alertRow, styles.flush, pressed && styles.rowPressed]}>
          <Text style={styles.label}>סיכום שבועי</Text>
          <Text style={[styles.pill, value ? styles.pillOn : styles.pillOff]}>{value ? 'פעיל' : 'כבוי'}</Text>
        </Pressable>
      )}
      {error ? (
        <Text role="alert" style={[styles.danger, styles.alertError]}>
          {error}
        </Text>
      ) : null}
    </Section>
  );
}

function GoogleCalendarSection({ audience, embedded }: { audience: CalendarAudience; embedded?: boolean }) {
  const params = useLocalSearchParams<{ gcal?: string | string[] }>();
  const [banner, setBanner] = useState<GcalBanner | null>(null);
  const [status, setStatus] = useState<Awaited<ReturnType<typeof getGoogleCalendarStatus>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [notConfigured, setNotConfigured] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  // Query params are not known to the static render, so the banner is applied
  // after mount, the same way the home screen applies /?c=.
  const showBanner = useCallback((next: GcalBanner) => {
    setBanner(next);
    if (next === 'unconfigured') setNotConfigured(true);
  }, []);

  useEffect(() => {
    const next = gcalQueryFeedback(params.gcal);
    if (!next) return;
    // The static page has no query string. The banner waits until after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- OAuth return query is unknown during static render
    showBanner(next);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('gcal')) return;
    url.searchParams.delete('gcal');
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  }, [params.gcal, showBanner]);

  useEffect(() => {
    let active = true;
    getGoogleCalendarStatus(audience).then(
      (row) => {
        if (!active) return;
        setStatus(row);
        setLoadError(false);
        setLoading(false);
      },
      () => {
        if (!active) return;
        setLoadError(true);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, audience]);

  const card = gcalCardState({ loading, loadError, notConfigured, status });

  const connect = async () => {
    setBusy(true);
    setActionError(null);
    try {
      const form = await googleCalendarConnectForm();
      if (Platform.OS !== 'web' || typeof document === 'undefined') {
        setActionError(GCAL_COPY.nativeOnly);
        return;
      }
      const node = document.createElement('form');
      node.method = 'POST';
      node.action = form.action;
      const fields: [string, string][] = [
        ['action', 'start'],
        ['access_token', form.accessToken],
      ];
      if (audience === 'student') fields.push(['audience', 'student']);
      for (const [name, value] of fields) {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        node.appendChild(input);
      }
      document.body.appendChild(node);
      node.submit();
    } catch {
      setActionError(GCAL_COPY.actionError);
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await disconnectGoogleCalendar(audience);
      setStatus({ connected: false, google_email: null, connected_at: null });
      setConfirming(false);
      setNotConfigured(false);
      setBanner(null);
    } catch {
      setActionError(GCAL_COPY.disconnectError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={GCAL_COPY.title} embedded={embedded}>
      {banner ? (
        <Text
          role="alert"
          style={[
            styles.alertError,
            styles.flush,
            banner === 'error' ? styles.danger : styles.bannerOk,
          ]}>
          {gcalBannerText(banner, audience)}
        </Text>
      ) : null}
      {card.kind === 'loading' ? (
        <LoadingState label="טוענים את חיבור היומן">
          <SkeletonRows count={1} />
        </LoadingState>
      ) : null}
      {card.kind === 'load_error' ? (
        <ErrorState
          message={GCAL_COPY.loadError}
          onRetry={() => {
            setLoadError(false);
            setLoading(true);
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
      {card.kind === 'not_configured' && banner !== 'unconfigured' ? (
        <Text role="alert" style={styles.bannerOk}>
          {GCAL_COPY.notConfigured}
        </Text>
      ) : null}
      {card.kind === 'disconnected' || card.kind === 'not_configured' ? (
        <Button title={GCAL_COPY.connect} onPress={() => void connect()} busy={busy} block />
      ) : null}
      {card.kind === 'connected' ? (
        <View style={styles.gcalConnected}>
          <View style={styles.gcalIdentity}>
            {card.email ? <Text style={[styles.email, styles.emailBreak]}>{card.email}</Text> : null}
            <Text style={[styles.pill, styles.pillOn]} accessibilityLabel={GCAL_COPY.connected}>
              {GCAL_COPY.connected}
            </Text>
          </View>
          {confirming ? (
            <View style={styles.gcalConfirm}>
              <Text style={styles.label}>{GCAL_COPY.disconnectConfirm}</Text>
              <Button title={GCAL_COPY.disconnectYes} variant="destructive" onPress={() => void disconnect()} busy={busy} block />
              <Button title={GCAL_COPY.cancel} variant="secondary" onPress={() => setConfirming(false)} disabled={busy} block />
            </View>
          ) : (
            <Button title={GCAL_COPY.disconnect} variant="secondary" onPress={() => setConfirming(true)} disabled={busy} block />
          )}
        </View>
      ) : null}
      {actionError ? (
        <Text role="alert" style={[styles.danger, styles.alertError]}>
          {actionError}
        </Text>
      ) : null}
    </Section>
  );
}

function BlockedUsersSection({ hideWhenEmpty }: { hideWhenEmpty: boolean }) {
  const [blocks, setBlocks] = useState<UserBlock[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unblockError, setUnblockError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listBlockedUsers().then(
      (rows) => active && setBlocks(rows),
      () => active && setLoadFailed(true),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const unblock = async (id: string) => {
    setBusyId(id);
    setUnblockError(null);
    try {
      await removeBlock(id);
      setBlocks((prev) => prev?.filter((row) => row.id !== id) ?? []);
    } catch {
      setUnblockError('לא ניתן לבטל את החסימה. נסו שוב.');
    } finally {
      setBusyId(null);
    }
  };

  // A student sees the section only while there is a block to undo. While
  // loading it stays hidden; a failed load shows the error so a block is
  // never stuck without a way to undo it.
  if (hideWhenEmpty && !loadFailed && (blocks === null || blocks.length === 0)) return null;

  return (
    <Section title="חסימות">
      {loadFailed ? (
        <ErrorState
          message="לא ניתן לטעון את החסימות."
          onRetry={() => {
            setLoadFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      ) : blocks === null ? (
        <LoadingState label="טוענים חסימות">
          <SkeletonRows count={1} />
        </LoadingState>
      ) : blocks.length === 0 ? (
        <EmptyState title="אין משתמשים חסומים." />
      ) : (
        <View style={styles.list}>
          {blocks.map((row) => (
            <View key={row.id} style={styles.alertRow}>
              <Text style={styles.label}>
                {row.label.trim() || 'משתמש'} · {formatDate(row.created_at)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`ביטול חסימה: ${row.label.trim() || 'משתמש'}`}
                disabled={busyId === row.id}
                onPress={() => void unblock(row.id)}
                hitSlop={8}
                style={({ pressed }) => [styles.alertDelete, pressed && styles.rowPressed]}>
                <Text style={styles.danger}>{busyId === row.id ? '…' : 'ביטול חסימה'}</Text>
              </Pressable>
            </View>
          ))}
          {unblockError ? (
            <Text role="alert" style={[styles.danger, styles.alertError]}>
              {unblockError}
            </Text>
          ) : null}
        </View>
      )}
    </Section>
  );
}

export default function Profile() {
  const { session, loading, role, isAdmin, roleLoading, signOut } = useAuth();
  const displayName = accountDisplayName(useAccount().account);

  if (loading) {
    return (
      <ScreenShell title="פרופיל" back={null}>
        <LoadingState label="טוענים את הפרופיל">
          <View style={styles.list}>
            <SkeletonRows count={3} />
          </View>
        </LoadingState>
      </ScreenShell>
    );
  }

  if (!session) {
    return (
      <ScreenShell title="פרופיל" back={null}>
        <LoginForm />
        <BecomeTutorCard />
        <LegalLinks />
      </ScreenShell>
    );
  }

  const items = navItems({ signedIn: true, role, roleLoading, isAdmin });
  const links = items.filter((item): item is NavLink => !('skeleton' in item));
  const skeletons = items.length - links.length;
  const showTutorJoin = !roleLoading && role !== 'tutor';
  const showAddPhone = !session.user.phone_confirmed_at;
  const showAddEmail = !session.user.email;
  return (
    <ScreenShell title={displayName ?? 'פרופיל'} back={null}>
      <InAppNotices />
      <Section>
        <View style={styles.account}>
          <View style={styles.accountIcon}>
            <Icon name="person" size={22} color={colors.primary} />
          </View>
          <View style={styles.accountText}>
            {displayName ? <Text style={styles.accountName}>{displayName}</Text> : null}
            <Text style={[styles.email, styles.emailBreak]}>{accountLabel(session.user)}</Text>
          </View>
        </View>
      </Section>
      {role === 'tutor' ? (
        <View style={styles.list}>
          <Row label="הפרופיל המקצועי שלי" onPress={() => router.push('/become-tutor')} />
          <Row label="הקבועים שלי" onPress={() => router.push('/tutor-students')} />
        </View>
      ) : null}
      {role === 'tutor' ? <TutorShareLink key={session.user.id} userId={session.user.id} /> : null}
      {showAddPhone ? <AddContactSection channel="phone" /> : null}
      <Section title="עדכונים">
        {role ? <GoogleCalendarSection embedded key={role} audience={role === 'tutor' ? 'tutor' : 'student'} /> : null}
        <WhatsappNoticesSection embedded userId={session.user.id} />
        {showAddEmail ? <AddContactSection embedded channel="email" /> : null}
        {role === 'tutor' ? <WeeklyDigestSection embedded userId={session.user.id} /> : null}
      </Section>
      <LessonReminderOffer moment="profile" />
      {role === 'tutor' ? null : <TutorAlertsSection />}
      {showTutorJoin ? <BecomeTutorCard /> : null}
      {roleLoading ? null : <BlockedUsersSection hideWhenEmpty={role !== 'tutor'} />}
      <View style={styles.list}>
        {links.map((item) => (
          <Row key={item.key} label={item.label} onPress={() => router.push(item.href)} />
        ))}
        {skeletons > 0 ? (
          <View role="progressbar" aria-label="טוענים את התפריט">
            <SkeletonRows count={skeletons} />
          </View>
        ) : null}
        <Row label="התנתקות" onPress={signOut} danger />
        <Row label="מחיקת חשבון" onPress={() => router.push('/delete-account')} danger />
      </View>
      <LegalLinks />
    </ScreenShell>
  );
}

const profileFieldLtr = { textAlign: 'left' as const };

const styles = StyleSheet.create({
  account: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  accountIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountText: { flex: 1, alignItems: 'flex-start' },
  accountName: { ...type.heading, color: colors.text },
  // Addresses are Latin: keep them left-to-right inside the RTL card.
  email: { ...type.body, fontWeight: fonts.medium, color: colors.text, writingDirection: 'ltr' },
  emailBreak: (Platform.OS === 'web' ? { wordBreak: 'break-all' } : {}) as TextStyle,
  list: {
    ...ui.card,
    padding: space.xs,
    gap: 0,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  // A lone setting row lines up with its section title.
  flush: { paddingHorizontal: 0 },
  // Extra room under the WhatsApp status pill, away from the email row below.
  noticeRow: { paddingBottom: space.md, paddingTop: space.xs },
  createAlert: {
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createAlertLabel: { ...type.small, fontWeight: fonts.bold, color: colors.primary },
  alertDelete: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  alertError: { ...type.small, paddingHorizontal: space.md, paddingBottom: space.sm },
  row: {
    minHeight: 52,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowPressed: { backgroundColor: colors.surface },
  collapsed: { gap: space.md },
  toggleEmbedded: { borderWidth: 0, paddingHorizontal: 0, boxShadow: undefined, backgroundColor: 'transparent' },
  toggleRow: {
    ...ui.card,
    minHeight: 52,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  pill: {
    ...type.body,
    fontWeight: fonts.bold,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    overflow: 'hidden',
    textAlign: 'center',
    minWidth: 72,
  },
  pillOn: { color: colors.success, backgroundColor: colors.successTint, borderColor: colors.success },
  pillOff: { color: colors.danger, backgroundColor: colors.dangerTint, borderColor: colors.danger },
  danger: { color: colors.danger },
  bannerOk: { ...type.small, color: colors.success, paddingBottom: space.sm },
  gcalConnected: { gap: space.sm },
  gcalIdentity: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  gcalConfirm: { gap: space.sm },
  skeletonLabel: { width: 120, height: 18, borderRadius: radius.sm },
});
