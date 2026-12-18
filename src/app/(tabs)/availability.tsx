import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip, ChoiceRow } from '@/components/Chip';
import { Enter } from '@/components/Enter';
import { DateField } from '@/components/DateField';
import { Field } from '@/components/Field';
import { PackageFields } from '@/components/PackageFields';
import { PressableScale } from '@/components/PressableScale';
import { ServiceMinutesField } from '@/components/ServiceMinutesField';
import { ScreenShell } from '@/components/ScreenShell';
import { AutoHideNotice } from '@/components/AutoHideNotice';
import { Banner, CollapsibleSection, GroupLabel } from '@/components/Section';
import { Segmented } from '@/components/Segmented';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import {
  addLessonType,
  addRule,
  addTimeOff,
  deleteLessonType,
  deleteRule,
  deleteTimeOff,
  getCalendar,
  getTutor,
  saveSettings,
  updateLessonType,
  updateRule,
  updateTimeOff,
  type Calendar,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  bookingRulesSummary,
  daysOffSummary,
  initialOpenSections,
  lessonTypesSummary,
  toggleSection,
  weeklyHoursSummary,
  type AvailabilitySection,
} from '@/lib/availabilitySummary';
import { isoToDisplay } from '@/lib/dateInput';
import { UNDO_MS } from '@/lib/autoHide';
import {
  formatTimeOfDay,
  jerusalemDay,
  parseDay,
  parsePrice,
  parseServiceMinutes,
  parseTimeOfDay,
  SERVICE_MINUTES_ERROR,
  serviceFormTitle,
  serviceNameError,
  SETTINGS_LIMITS,
  digitsOnly,
  formatPrice,
  PACKAGE_PAYMENT_NOTE,
  packageColumns,
  packageLabel,
  parsePackage,
  tutorDomains,
  validateSettings,
  WEEKDAYS,
  type AvailabilityRule,
  type LessonType,
  type NumericSetting,
  type TimeOff,
  type Tutor,
  type TutorSettings,
} from '@/lib/domain';

// lesson_types.price_ils is a Postgres integer; any value from 0 (free) up is valid.
const MAX_PRICE_ILS = 2147483647;

function lessonMeta(t: LessonType): string {
  const base = `${t.minutes} דקות · ${formatPrice(t.price_ils)}`;
  const pkg = packageLabel(t.package_sessions, t.package_price_ils);
  return pkg ? `${base} · ${pkg}` : base;
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <ScreenShell title="זמינות ויומן" subtitle="כל השעות לפי שעון ישראל." back={null}>
      {children}
    </ScreenShell>
  );
}

export default function AvailabilityScreen() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <Shell>
        <LoadingState label="טוענים את היומן" sections={3} />
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell>
        <SignInPrompt message="כדי לנהל את היומן יש להתחבר." next="/availability" />
      </Shell>
    );
  }
  // Keyed by user so switching accounts drops the previous user's data.
  return <Availability key={session.user.id} userId={session.user.id} />;
}

type Data = { tutor: Tutor | null; calendar: Calendar };

const fetchData = async (userId: string): Promise<Data> => {
  const [tutor, calendar] = await Promise.all([getTutor(userId), getCalendar(userId)]);
  return { tutor, calendar };
};

// Database errors -> Hebrew.
function saveError(e: unknown): string {
  const message = e instanceof Error ? e.message : '';
  if (/availability_rules_no_overlap/.test(message)) return 'הטווח חופף לטווח קיים באותו יום.';
  if (/used by an upcoming booking/.test(message)) return 'יש שיעורים קרובים מסוג זה, ולכן אי אפשר למחוק אותו. אפשר לערוך אותו.';
  return 'השמירה נכשלה. בדקו את הערכים ונסו שוב.';
}

function RemoveButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`מחיקת ${label}`}
      onPress={onPress}
      hitSlop={6}
      style={styles.iconButton}>
      <Text style={styles.remove}>✕</Text>
    </PressableScale>
  );
}

function EditButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`עריכת ${label}`}
      onPress={onPress}
      hitSlop={6}
      style={styles.iconButton}>
      <Text style={styles.edit}>✎</Text>
    </PressableScale>
  );
}

// One saved item (a lesson type, days off) with its edit and delete buttons.
function ItemRow({ title, meta, label, onEdit, onRemove }: {
  title: string;
  meta?: string;
  label: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <View style={styles.item}>
      <View style={styles.itemText}>
        <Text style={styles.itemTitle}>{title}</Text>
        {meta ? <Text style={ui.muted}>{meta}</Text> : null}
      </View>
      <View style={styles.itemActions}>
        <EditButton label={label} onPress={onEdit} />
        <RemoveButton label={label} onPress={onRemove} />
      </View>
    </View>
  );
}

// The add/edit form under a section's items.
function FormPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.panel}>
      <GroupLabel>{title}</GroupLabel>
      {children}
    </View>
  );
}

// Add/save button, plus a cancel button while editing an existing row.
function FormButtons({ editing, busy, onSubmit, onCancel }: {
  editing: boolean;
  busy: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={ui.row}>
      <Button title={editing ? 'שמירה' : 'הוספה'} onPress={onSubmit} busy={busy} />
      {editing ? <Button title="ביטול עריכה" variant="ghost" onPress={onCancel} /> : null}
    </View>
  );
}

function Availability({ userId }: { userId: string }) {
  // ?section=types (or a comma list) opens those sections on arrival.
  const { section } = useLocalSearchParams<{ section?: string }>();
  const [data, setData] = useState<Data | null>(null);
  // Chosen once, when the calendar first loads; then only the pro toggles.
  const [open, setOpen] = useState<ReadonlySet<AvailabilitySection>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  // A ref, not state, so a second tap in the same frame is already refused.
  const writing = useRef(false);

  useEffect(() => {
    let active = true;
    fetchData(userId).then(
      (loaded) => {
        if (!active) return;
        setData(loaded);
        setOpen(initialOpenSections(loaded.calendar, section));
      },
      () => active && setError('לא הצלחנו לטעון את היומן'),
    );
    return () => {
      active = false;
    };
    // The deep link is read once, with the first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, attempt]);

  if (!data) {
    return (
      <Shell>
        {error ? (
          <ErrorState
            message={error}
            onRetry={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
          <LoadingState label="טוענים את היומן" sections={3} />
        )}
      </Shell>
    );
  }
  if (!data.tutor) {
    return (
      <Shell>
        <EmptyState
          title="עדיין אין לך פרופיל מקצועי."
          hint="אחרי שממלאים פרופיל מגדירים כאן שעות פעילות וסוגי שיעורים."
          action={{ title: 'הצטרפות כבעלי מקצוע', onPress: () => router.push('/become-pro'), primary: true }}
        />
      </Shell>
    );
  }

  // Runs a write, then reloads. Returns whether it succeeded; refuses while
  // another write is in flight, so a double tap cannot write twice.
  async function run(write: () => Promise<void>): Promise<boolean> {
    if (writing.current) return false;
    writing.current = true;
    setBusy(true);
    setError(null);
    try {
      await write();
      setData(await fetchData(userId));
      return true;
    } catch (e) {
      setError(saveError(e));
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  const toggle = (key: AvailabilitySection) => () => setOpen((old) => toggleSection(old, key));
  const shared = { userId, run, busy };

  return (
    <Shell>
      {error ? <Banner tone="danger" message={error} /> : null}
      <Enter>
        <WeeklyHours {...shared} calendar={data.calendar} open={open.has('hours')} onToggle={toggle('hours')} />
      </Enter>
      <Enter index={1}>
        <LessonTypes
          {...shared}
          subjects={data.tutor.subjects}
          calendar={data.calendar}
          open={open.has('types')}
          onToggle={toggle('types')}
        />
      </Enter>
      <Enter index={2}>
        <DaysOff {...shared} calendar={data.calendar} open={open.has('off')} onToggle={toggle('off')} />
      </Enter>
      <Enter index={3}>
        <Rules
          key={JSON.stringify(settingsOf(data.tutor))}
          {...shared}
          tutor={data.tutor}
          open={open.has('rules')}
          onToggle={toggle('rules')}
        />
      </Enter>
    </Shell>
  );
}

type Collapsible = { open: boolean; onToggle: () => void };

type SectionProps = Collapsible & {
  userId: string;
  calendar: Calendar;
  run: (write: () => Promise<void>) => Promise<boolean>;
  busy: boolean;
};

function WeeklyHours({ userId, calendar, run, busy, open, onToggle }: SectionProps) {
  const [weekday, setWeekday] = useState(0);
  const [from, setFrom] = useState('16:00');
  const [to, setTo] = useState('20:00');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [undo, setUndo] = useState<AvailabilityRule | null>(null);

  function edit(r: AvailabilityRule) {
    setEditingId(r.id);
    setWeekday(r.weekday);
    setFrom(formatTimeOfDay(r.start_min));
    setTo(formatTimeOfDay(r.end_min));
    setInvalid(null);
  }

  async function submit() {
    const start = parseTimeOfDay(from);
    const end = parseTimeOfDay(to);
    if (start === null || end === null) {
      setInvalid('שעה בפורמט שעות:דקות, ברבעי שעה, בין 06:00 ל-24:00');
      return;
    }
    if (start >= end) {
      setInvalid('שעת הסיום חייבת להיות אחרי שעת ההתחלה');
      return;
    }
    setInvalid(null);
    const range = { weekday, start_min: start, end_min: end };
    const saved = await run(() => (editingId ? updateRule(editingId, range) : addRule({ tutor_id: userId, ...range })));
    if (saved) setEditingId(null);
  }

  async function remove(rule: AvailabilityRule) {
    const ok = await run(() => deleteRule(rule.id));
    if (!ok) return;
    if (editingId === rule.id) setEditingId(null);
    setUndo(rule);
  }

  async function undoRemove() {
    const rule = undo;
    if (!rule) return;
    const ok = await run(() =>
      addRule({ tutor_id: userId, weekday: rule.weekday, start_min: rule.start_min, end_min: rule.end_min }),
    );
    if (ok) setUndo(null);
  }

  return (
    <CollapsibleSection
      title="שעות פעילות שבועיות"
      summary={weeklyHoursSummary(calendar.rules)}
      hint="אפשר כמה טווחים ביום; הזמן שביניהם הוא הפסקה."
      open={open}
      onToggle={onToggle}>
      <View>
        {WEEKDAYS.map((name, day) => {
          const ranges = calendar.rules.filter((r) => r.weekday === day);
          return (
            <View key={name} style={styles.weekday}>
              <Text style={styles.weekdayName}>{name}</Text>
              <View style={[ui.row, styles.flex]}>
                {ranges.length === 0 ? <Text style={styles.closed}>סגור</Text> : null}
                {ranges.map((r) => (
                  <View key={r.id} style={styles.pill}>
                    <Text style={styles.pillText}>
                      {formatTimeOfDay(r.start_min)}–{formatTimeOfDay(r.end_min)}
                    </Text>
                    <EditButton label="טווח" onPress={() => edit(r)} />
                    <RemoveButton label="טווח" onPress={() => void remove(r)} />
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </View>
      {undo ? (
        <AutoHideNotice
          noticeKey={undo.id}
          ms={UNDO_MS}
          onHide={() => setUndo((current) => (current?.id === undo.id ? null : current))}>
          <View style={styles.undoRow}>
            <Text style={styles.undoText}>
              {`שעות ${WEEKDAYS[undo.weekday]} \u2066${formatTimeOfDay(undo.start_min)}–${formatTimeOfDay(undo.end_min)}\u2069 הוסרו`}
            </Text>
            <Button title="ביטול" variant="ghost" onPress={() => void undoRemove()} disabled={busy} />
          </View>
        </AutoHideNotice>
      ) : null}
      <FormPanel title={editingId ? 'עריכת טווח' : 'הוספת טווח'}>
        <ChoiceRow label="יום בשבוע">
          {WEEKDAYS.map((name, day) => (
            <Chip kind="radio" key={name} label={name} selected={weekday === day} onPress={() => setWeekday(day)} />
          ))}
        </ChoiceRow>
        <View style={styles.pair}>
          <View style={styles.flex}>
            <Field label="משעה" value={from} onChangeText={setFrom} placeholder="16:00" style={styles.ltr} />
          </View>
          <View style={styles.flex}>
            <Field label="עד שעה" value={to} onChangeText={setTo} placeholder="20:00" style={styles.ltr} />
          </View>
        </View>
        {invalid ? (
          <Text role="alert" accessibilityLiveRegion="polite" style={ui.error}>
            {invalid}
          </Text>
        ) : null}
        <FormButtons editing={editingId !== null} busy={busy} onSubmit={submit} onCancel={() => setEditingId(null)} />
      </FormPanel>
    </CollapsibleSection>
  );
}

function LessonTypes({ userId, subjects, calendar, run, busy, open, onToggle }: SectionProps & { subjects: readonly string[] }) {
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState('60');
  const [price, setPrice] = useState('');
  const [packageSessions, setPackageSessions] = useState('');
  const [packagePrice, setPackagePrice] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const domains = tutorDomains(subjects);
  const formTitle = serviceFormTitle(domains.length === 1 ? domains[0] : undefined, editingId !== null);

  function edit(t: LessonType) {
    setEditingId(t.id);
    setName(t.name);
    setMinutes(String(t.minutes));
    setPrice(String(t.price_ils));
    setPackageSessions(t.package_sessions == null ? '' : String(t.package_sessions));
    setPackagePrice(t.package_price_ils == null ? '' : String(t.package_price_ils));
    setInvalid(null);
  }

  function reset() {
    setEditingId(null);
    setName('');
    setMinutes('60');
    setPrice('');
    setPackageSessions('');
    setPackagePrice('');
  }

  async function submit() {
    const nameError = serviceNameError(name);
    if (nameError) {
      setInvalid(nameError);
      return;
    }
    const parsedMinutes = parseServiceMinutes(minutes);
    if (parsedMinutes === null) {
      setInvalid(SERVICE_MINUTES_ERROR);
      return;
    }
    const priceIls = parsePrice(price, MAX_PRICE_ILS);
    if (priceIls === null) {
      setInvalid('יש להזין מחיר בשקלים, במספר שלם');
      return;
    }
    const pkg = parsePackage(packageSessions, packagePrice);
    if (pkg && 'error' in pkg) {
      setInvalid(pkg.error);
      return;
    }
    setInvalid(null);
    const values = { name: name.trim(), minutes: parsedMinutes, price_ils: priceIls, ...packageColumns(pkg) };
    const saved = await run(() =>
      editingId ? updateLessonType(editingId, values) : addLessonType({ tutor_id: userId, ...values }),
    );
    if (saved) reset();
  }

  return (
    <CollapsibleSection
      title="סוגי שיעורים ומחירים"
      summary={lessonTypesSummary(calendar.lessonTypes)}
      hint={`כרטיסייה היא לתצוגה בלבד. ${PACKAGE_PAYMENT_NOTE}`}
      open={open}
      onToggle={onToggle}>
      {calendar.lessonTypes.length === 0 ? (
        <EmptyState title="אין עדיין סוגי שיעורים; בלעדיהם אי אפשר להזמין אצלך." />
      ) : null}
      {calendar.lessonTypes.map((t) => (
        <ItemRow
          key={t.id}
          title={t.name}
          meta={lessonMeta(t)}
          label={t.name}
          onEdit={() => edit(t)}
          onRemove={async () => {
            if ((await run(() => deleteLessonType(t.id))) && editingId === t.id) reset();
          }}
        />
      ))}
      <FormPanel title={formTitle}>
        <Field label="שם" value={name} onChangeText={setName} maxLength={40} />
        <ServiceMinutesField value={minutes} onChange={setMinutes} />
        <Field label="מחיר (₪)" value={price} onChangeText={(v) => setPrice(digitsOnly(v))} inputMode="numeric" />
        <PackageFields
          sessions={packageSessions}
          price={packagePrice}
          onSessions={setPackageSessions}
          onPrice={setPackagePrice}
        />
        {invalid ? (
          <Text role="alert" accessibilityLiveRegion="polite" style={ui.error}>
            {invalid}
          </Text>
        ) : null}
        <FormButtons editing={editingId !== null} busy={busy} onSubmit={submit} onCancel={reset} />
      </FormPanel>
    </CollapsibleSection>
  );
}

function DaysOff({ userId, calendar, run, busy, open, onToggle }: SectionProps) {
  const today = jerusalemDay(new Date());
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);

  function edit(t: TimeOff) {
    setEditingId(t.id);
    setFirst(t.first_day);
    setLast(t.last_day === t.first_day ? '' : t.last_day);
    setInvalid(null);
  }

  function reset() {
    setEditingId(null);
    setFirst('');
    setLast('');
    setInvalid(null);
  }

  async function submit() {
    const firstDay = parseDay(first);
    const lastDay = last.trim() ? parseDay(last) : firstDay;
    if (!firstDay || !lastDay) {
      setInvalid('יש להזין תאריך תקין');
      return;
    }
    if (lastDay < firstDay) {
      setInvalid('תאריך הסיום לא יכול להיות לפני תאריך ההתחלה');
      return;
    }
    setInvalid(null);
    const range = { first_day: firstDay, last_day: lastDay };
    const saved = await run(() => (editingId ? updateTimeOff(editingId, range) : addTimeOff({ tutor_id: userId, ...range })));
    if (saved) reset();
  }

  return (
    <CollapsibleSection
      title="ימי חופש"
      summary={daysOffSummary(calendar.timeOff)}
      hint="בימים האלה לא יוצעו מועדים."
      open={open}
      onToggle={onToggle}>
      {calendar.timeOff.length === 0 ? <EmptyState title="אין ימי חופש מתוכננים." /> : null}
      {calendar.timeOff.map((t) => (
        <ItemRow
          key={t.id}
          title={
            t.first_day === t.last_day
              ? isoToDisplay(t.first_day)
              : `${isoToDisplay(t.first_day)} – ${isoToDisplay(t.last_day)}`
          }
          label="ימי חופש"
          onEdit={() => edit(t)}
          onRemove={async () => {
            if ((await run(() => deleteTimeOff(t.id))) && editingId === t.id) reset();
          }}
        />
      ))}
      <FormPanel title={editingId ? 'עריכת ימי חופש' : 'הוספת ימי חופש'}>
        <View style={styles.pair}>
          <View style={styles.flex}>
            <DateField label="מתאריך" value={first} onChange={setFirst} min={today} />
          </View>
          <View style={styles.flex}>
            <DateField label="עד תאריך (לא חובה)" value={last} onChange={setLast} min={first || today} />
          </View>
        </View>
        {invalid ? (
          <Text role="alert" accessibilityLiveRegion="polite" style={ui.error}>
            {invalid}
          </Text>
        ) : null}
        <FormButtons editing={editingId !== null} busy={busy} onSubmit={submit} onCancel={reset} />
      </FormPanel>
    </CollapsibleSection>
  );
}

const HORIZON_EXPLANATION = '2 = היום ומחר. 7 = השבוע הקרוב, כולל היום.';

const settingHint = (key: NumericSetting) => {
  const range = `${SETTINGS_LIMITS[key].min}–${SETTINGS_LIMITS[key].max}`;
  return key === 'horizon_days' ? `${range}. ${HORIZON_EXPLANATION}` : range;
};

const settingsOf = (t: Tutor): TutorSettings => ({
  buffer_min: t.buffer_min,
  horizon_days: t.horizon_days,
  min_notice_hours: t.min_notice_hours,
  cancel_window_hours: t.cancel_window_hours,
  auto_confirm: t.auto_confirm,
});

function Rules({ userId, tutor, run, busy, open, onToggle }: Collapsible & {
  userId: string;
  tutor: Tutor;
  run: SectionProps['run'];
  busy: boolean;
}) {
  const initial = settingsOf(tutor);
  const [values, setValues] = useState<Record<NumericSetting, string>>({
    buffer_min: String(initial.buffer_min),
    horizon_days: String(initial.horizon_days),
    min_notice_hours: String(initial.min_notice_hours),
    cancel_window_hours: String(initial.cancel_window_hours),
  });
  const [autoConfirm, setAutoConfirm] = useState(initial.auto_confirm);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    const settings: TutorSettings = {
      buffer_min: Number(values.buffer_min),
      horizon_days: Number(values.horizon_days),
      min_notice_hours: Number(values.min_notice_hours),
      cancel_window_hours: Number(values.cancel_window_hours),
      auto_confirm: autoConfirm,
    };
    const problem = Object.values(values).some((v) => !/^\d+$/.test(v.trim()))
      ? 'יש להזין מספרים שלמים'
      : validateSettings(settings);
    setInvalid(problem);
    if (problem) return;
    setSaved(await run(() => saveSettings(userId, settings)));
  }

  return (
    <CollapsibleSection title="כללי הזמנה" summary={bookingRulesSummary(initial)} open={open} onToggle={onToggle}>
      {(Object.keys(SETTINGS_LIMITS) as NumericSetting[]).map((key) => (
        <Field
          key={key}
          label={SETTINGS_LIMITS[key].label}
          value={values[key]}
          onChangeText={(v) => {
            setSaved(false);
            setValues((old) => ({ ...old, [key]: digitsOnly(v) }));
          }}
          inputMode="numeric"
          hint={settingHint(key)}
        />
      ))}
      <GroupLabel>אישור הזמנות</GroupLabel>
      <Segmented
        label="אישור הזמנות"
        options={[
          { value: 'manual', label: 'אישור ידני' },
          { value: 'auto', label: 'אישור אוטומטי' },
        ]}
        value={autoConfirm ? 'auto' : 'manual'}
        onChange={(v) => setAutoConfirm(v === 'auto')}
      />
      {invalid ? <Banner tone="danger" message={invalid} /> : null}
      {saved ? (
        <AutoHideNotice onHide={() => setSaved(false)}>
          <Banner tone="success" message="נשמר." />
        </AutoHideNotice>
      ) : null}
      <Button title="שמירת הכללים" onPress={save} busy={busy} block />
    </CollapsibleSection>
  );
}

const styles = StyleSheet.create({
  weekday: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingVertical: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  weekdayName: { ...type.body, width: 52, fontSize: 15, fontWeight: fonts.medium, color: colors.text },
  closed: { ...type.small, color: colors.muted },
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: space.sm },
  undoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  undoText: { ...type.small, color: colors.text, flex: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingStart: space.md,
    paddingEnd: space.xs,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
  },
  pillText: {
    ...type.small,
    fontWeight: fonts.medium,
    color: colors.primary,
    writingDirection: 'ltr',
    fontVariant: ['tabular-nums'],
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  itemText: { flex: 1, gap: 2, alignItems: 'flex-start' },
  itemTitle: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  itemActions: { flexDirection: 'row', gap: space.xs },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remove: { ...type.small, color: colors.danger },
  edit: { ...type.body, color: colors.primary },
  panel: {
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  ltr: { textAlign: 'left' },
});
