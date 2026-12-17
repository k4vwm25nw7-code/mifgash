import { Link, router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Enter } from '@/components/Enter';
import { Field } from '@/components/Field';
import { GenderChoice } from '@/components/GenderChoice';
import { LinkCard } from '@/components/LinkCard';
import { LocalityCoverage, type Coverage } from '@/components/LocalityCoverage';
import { PressableScale } from '@/components/PressableScale';
import { ScreenShell } from '@/components/ScreenShell';
import { AutoHideNotice } from '@/components/AutoHideNotice';
import { Banner, GroupLabel, Section } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { ErrorState, LoadingState } from '@/components/States';
import { colors, radius, space, type, ui } from '@/components/theme';
import { fetchLocalities, getTutor, getTutorPrivate, removeAvatar, saveTutor, uploadAvatar } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AvatarError, chooseAndUploadAvatar, chooseAvatar, type PickedAvatar } from '@/lib/avatar';
import {
  asksGender,
  bagrutSubjectsWithUnitChoice,
  bagrutUnitOptions,
  bagrutUnitToken,
  DOMAINS,
  FITNESS_LEVELS,
  FITNESS_SUBJECT_GROUPS,
  FITNESS_SUBJECTS,
  accountPhoneField,
  formatIsraeliPhone,
  LEVELS,
  MUSIC_LEVELS,
  MUSIC_SUBJECTS,
  optionalPaymentUrl,
  parseTutorContact,
  pruneBagrutUnits,
  parseTutorPayment,
  pruneCoverageEdits,
  type TutorPaymentStored,
  replaceGroup,
  SUBJECTS,
  subjectLevelError,
  teachingModeError,
  toggleBagrutUnit,
  valuesIn,
  type ContactErrors,
  type TutorContact,
  type TutorGender,
  type TutorStatus,
} from '@/lib/domain';
import { groupStartsOpen, nextSteps, photoPreviewUri, selectedCountLabel } from '@/lib/tutorJoin';

// regions is legacy: loaded and saved back unchanged, no longer edited.
type Form = Coverage & {
  display_name: string;
  bio: string;
  subjects: string[];
  levels: string[];
  bagrut_units: string[];
  regions: string[];
  payment_url: string;
  accepts_bit: boolean;
  accepts_paybox: boolean;
  accepts_cash: boolean;
  payment_phone: string;
  phone: string;
  email: string;
  whatsapp: string;
  // The WhatsApp number is the phone number.
  whatsapp_same: boolean;
  gender: TutorGender | null;
};

const EMPTY: Form = {
  display_name: '',
  bio: '',
  subjects: [],
  levels: [],
  bagrut_units: [],
  regions: [],
  online: false,
  in_person: false,
  at_home: false,
  base_locality_id: null,
  radius_km: null,
  extra_locality_ids: [],
  excluded_locality_ids: [],
  payment_url: '',
  accepts_bit: false,
  accepts_paybox: false,
  accepts_cash: false,
  payment_phone: '',
  phone: '',
  email: '',
  whatsapp: '',
  whatsapp_same: true,
  gender: null,
};

const STATUS_TONE = { pending: 'warning', approved: 'success', rejected: 'danger' } as const;

const STATUS_COPY: Record<TutorStatus, string> = {
  pending: 'הפרופיל ממתין לאישור מנהל. לאחר האישור יישלח עדכון.',
  approved: 'הפרופיל אושר ומוצג בחיפוש.',
  rejected: 'הפרופיל לא אושר. לפרטים ניתן לפנות למנהל האתר.',
};

function validate(f: Form): string | null {
  if (!f.display_name.trim()) return 'יש להזין שם';
  const vocabulary = subjectLevelError(f.subjects, f.levels);
  if (vocabulary) return vocabulary;
  return teachingModeError(f);
}

type Parsed = { payment_url: string | null } & TutorContact & TutorPaymentStored;
type FieldErrors = Partial<Record<'payment_url' | 'payment_phone', string>> & ContactErrors;

// The values to save, or a message per invalid field (contact rules in parseTutorContact).
function parseFields(f: Form): { values: Parsed } | { errors: FieldErrors } {
  const errors: FieldErrors = {};
  const payment = optionalPaymentUrl(f.payment_url);
  if ('error' in payment) errors.payment_url = payment.error;
  const methods = parseTutorPayment({
    accepts_bit: f.accepts_bit,
    accepts_paybox: f.accepts_paybox,
    accepts_cash: f.accepts_cash,
    payment_phone: f.payment_phone,
  });
  if ('errors' in methods && methods.errors.payment_phone) {
    errors.payment_phone = methods.errors.payment_phone;
  }
  const contact = parseTutorContact(f);
  if ('errors' in contact) Object.assign(errors, contact.errors);
  if ('error' in payment || 'errors' in methods || 'errors' in contact || Object.keys(errors).length > 0) {
    return { errors };
  }
  return { values: { payment_url: payment.url, ...methods.values, ...contact.values } };
}

function Checkbox({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={styles.checkRow}>
      <View style={[styles.checkBox, value && styles.checkBoxOn]}>
        {value ? <Text style={styles.checkMark}>✓</Text> : null}
      </View>
      <Text style={ui.text}>{label}</Text>
    </PressableScale>
  );
}

const PHOTO_NOT_UPLOADED = 'הפרופיל נשמר, אבל התמונה לא הועלתה. אפשר לנסות שוב מכאן.';

// With a tutor profile, upload and removal save at once (storage policies
// check the tutor role). Without one (draft), the chosen photo is only kept
// locally and submit uploads it right after creating the profile.
function PhotoPicker({ userId, name, photoUrl, onChange, draft, onDraftChange }: {
  userId: string;
  name: string;
  photoUrl: string | null;
  onChange: (url: string | null) => void;
  draft?: PickedAvatar | null;
  onDraftChange?: (picked: PickedAvatar | null) => void;
}) {
  // picking: the system picker is open, so the button is disabled but shows
  // no spinner; busy starts once a file was chosen.
  const [phase, setPhase] = useState<'idle' | 'picking' | 'busy'>('idle');
  const [error, setError] = useState<string | null>(null);
  const uri = photoPreviewUri(photoUrl, draft?.uri);
  const busy = phase === 'busy';

  async function run(start: 'picking' | 'busy', action: () => Promise<void>) {
    setPhase(start);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof AvatarError ? e.message : 'עדכון התמונה נכשל. נסו שוב.');
    } finally {
      setPhase('idle');
    }
  }

  // The native picker covers the screen and does not report the choice, so
  // native shows the spinner from the start as before.
  const replace = () =>
    run(Platform.OS === 'web' ? 'picking' : 'busy', async () => {
      const chosen = () => setPhase('busy');
      if (onDraftChange) {
        const picked = await chooseAvatar(chosen);
        if (picked) onDraftChange(picked);
        return;
      }
      const url = await chooseAndUploadAvatar(userId, chosen);
      if (url) onChange(url);
    });
  const remove = () =>
    run('busy', async () => {
      if (onDraftChange) {
        onDraftChange(null);
        return;
      }
      await removeAvatar(userId);
      onChange(null);
    });

  return (
    <View style={styles.group}>
      <GroupLabel>תמונת פרופיל (לא חובה)</GroupLabel>
      <View style={styles.photoRow}>
        <Avatar name={name || '?'} uri={uri} size={80} />
        <View style={styles.photoActions}>
          <Button title="החלפת תמונה" variant="secondary" onPress={replace} busy={busy} disabled={phase === 'picking'} />
          {uri ? <Button title="הסרה" variant="ghost" onPress={remove} disabled={phase !== 'idle'} /> : null}
        </View>
      </View>
      {error ? <Banner tone="danger" message={error} /> : null}
    </View>
  );
}

// A collapsible group of subject chips; the header counts the chosen subjects.
function SubjectGroup({ title, count, open, onToggle, children }: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const label = selectedCountLabel(title, count);
  return (
    <View style={styles.group}>
      <PressableScale
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={label}
        onPress={onToggle}
        style={styles.groupHeader}>
        <Text style={styles.groupTitle}>{label}</Text>
        <Text style={styles.groupChevron}>{open ? '▴' : '▾'}</Text>
      </PressableScale>
      {open ? children : null}
    </View>
  );
}

function NextSteps({ hasPhoto }: { hasPhoto: boolean }) {
  return (
    <Section title="הצעדים הבאים" hint="כדי שתלמידים יוכלו להזמין שיעור:">
      {nextSteps(hasPhoto).map((step) => (
        <View
          key={step.key}
          accessible
          accessibilityLabel={`${step.label}: ${step.done ? 'הושלם' : 'חסר'}`}
          style={styles.stepRow}>
          <Text style={[styles.stepMark, step.done ? styles.stepDone : styles.stepMissing]}>
            {step.done ? '✓' : '✗'}
          </Text>
          <Text style={ui.text}>{step.label}</Text>
        </View>
      ))}
      <Button title="להוספת סוגי שיעורים ושעות" onPress={() => router.push('/availability')} />
    </Section>
  );
}

function MultiSelect({
  label,
  options,
  groups,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  groups?: readonly { label: string; subjects: readonly string[] }[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const blocks = groups ?? [{ label: '', subjects: options }];
  return (
    <View style={styles.group}>
      <GroupLabel>{label}</GroupLabel>
      {blocks.map((block) => (
        <View key={block.label || label} style={styles.group}>
          {block.label ? <GroupLabel>{block.label}</GroupLabel> : null}
          <View style={ui.row}>
            {block.subjects.map((o) => (
              <Chip
                key={o}
                label={o}
                selected={value.includes(o)}
                onPress={() => onChange(value.includes(o) ? value.filter((v) => v !== o) : [...value, o])}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function BagrutUnitsPicker({
  subjects,
  levels,
  value,
  onChange,
}: {
  subjects: string[];
  levels: string[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  if (!levels.includes('בגרויות')) return null;
  const rows = bagrutSubjectsWithUnitChoice(subjects);
  if (rows.length === 0) return null;
  return (
    <View style={styles.group}>
      <GroupLabel>יחידות לימוד בבגרות (לא חובה)</GroupLabel>
      {rows.map((subject) => (
        <View key={subject} style={styles.bagrutRow}>
          <Text style={styles.bagrutSubject}>{subject}</Text>
          <View style={ui.row}>
            {bagrutUnitOptions(subject).map((units) => {
              const token = bagrutUnitToken(subject, units);
              return (
                <Chip
                  key={token}
                  label={String(units)}
                  selected={value.includes(token)}
                  onPress={() => onChange(toggleBagrutUnit(value, token) ?? [])}
                />
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

// The title waits for the profile: it differs for new and existing tutors.
function Shell({ status, footer, children }: {
  status?: TutorStatus | null;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ScreenShell
      title={status === undefined ? undefined : status ? 'הפרופיל המקצועי שלי' : 'הצטרפות כבעלי מקצוע'}
      subtitle={status ? 'הפרטים שתלמידים רואים בחיפוש ובפרופיל' : 'מלמדים או מאמנים? ההצטרפות לוקחת כמה דקות'}
      footer={footer}>
      {children}
    </ScreenShell>
  );
}

export default function BecomeTutor() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <Shell>
        <LoadingState label="טוענים את הפרופיל" sections={3} />
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell status={null}>
        <SignInPrompt message="כדי להצטרף כבעלי מקצוע יש להתחבר." next="/become-tutor" />
      </Shell>
    );
  }
  // Keyed by user so switching accounts drops the previous user's private data.
  return <TutorForm key={session.user.id} userId={session.user.id} accountPhone={session.user.phone ?? null} />;
}

function TutorForm({ userId, accountPhone }: { userId: string; accountPhone: string | null }) {
  const { refreshRole } = useAuth();
  const [form, setForm] = useState<Form | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<TutorStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  // A photo chosen before the profile exists; submit uploads it.
  const [draftPhoto, setDraftPhoto] = useState<PickedAvatar | null>(null);
  // Set by the first save of a new tutor; shows the next-steps checklist.
  const [created, setCreated] = useState(false);
  const [openGroups, setOpenGroups] = useState({ study: false, music: false, fitness: false });
  const [paymentLinkOpen, setPaymentLinkOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getTutor(userId), getTutorPrivate(userId)])
      .then(([tutor, priv]) => {
        if (!active) return;
        setStatus(tutor?.status ?? null);
        setPhotoUrl(tutor?.photo_url ?? null);
        setOpenGroups({
          study: groupStartsOpen(!!tutor, valuesIn(tutor?.subjects ?? [], SUBJECTS).length),
          music: groupStartsOpen(!!tutor, valuesIn(tutor?.subjects ?? [], MUSIC_SUBJECTS).length),
          fitness: groupStartsOpen(!!tutor, valuesIn(tutor?.subjects ?? [], FITNESS_SUBJECTS).length),
        });
        setPaymentLinkOpen(!!priv?.payment_url);
        setForm(
          tutor
            ? {
                display_name: tutor.display_name,
                bio: tutor.bio,
                subjects: tutor.subjects,
                levels: tutor.levels,
                bagrut_units: tutor.bagrut_units,
                regions: tutor.regions,
                online: tutor.online,
                in_person: tutor.in_person,
                at_home: tutor.at_home,
                base_locality_id: tutor.base_locality_id,
                radius_km: tutor.radius_km,
                extra_locality_ids: tutor.extra_locality_ids,
                excluded_locality_ids: tutor.excluded_locality_ids,
                payment_url: priv?.payment_url ?? '',
                accepts_bit: priv?.accepts_bit ?? false,
                accepts_paybox: priv?.accepts_paybox ?? false,
                accepts_cash: priv?.accepts_cash ?? false,
                payment_phone: priv?.payment_phone ? formatIsraeliPhone(priv.payment_phone) : '',
                phone: tutor.phone ? formatIsraeliPhone(tutor.phone) : '',
                email: tutor.email ?? '',
                // Starts on when both are equal, including both empty.
                whatsapp_same: tutor.whatsapp === tutor.phone,
                whatsapp: tutor.whatsapp && tutor.whatsapp !== tutor.phone ? formatIsraeliPhone(tutor.whatsapp) : '',
                gender: tutor.gender,
              }
            : { ...EMPTY, phone: accountPhoneField(accountPhone) },
        );
      })
      .catch(() => active && setError('לא הצלחנו לטעון את הפרופיל'));
    return () => {
      active = false;
    };
  }, [userId, accountPhone]);

  if (!form) {
    return (
      <Shell status={error ? null : undefined}>
        {error ? <ErrorState message={error} /> : <LoadingState label="טוענים את הפרופיל" sections={3} />}
      </Shell>
    );
  }

  const patch = (changes: Partial<Form>) => {
    setSaved(false);
    setForm((f) => (f ? { ...f, ...changes } : f));
  };
  const update = <K extends keyof Form>(key: K) => (value: Form[K]) => patch({ [key]: value } as Partial<Form>);

  async function submit() {
    if (!form) return;
    const invalid = validate(form);
    const parsed = parseFields(form);
    setFieldErrors('errors' in parsed ? parsed.errors : {});
    setError(invalid ?? ('errors' in parsed ? 'יש לתקן את השדות המסומנים' : null));
    if (invalid || 'errors' in parsed) return;
    const { payment_url, accepts_bit, accepts_paybox, accepts_cash, payment_phone, ...contact } = parsed.values;
    const isNew = status === null;
    setBusy(true);
    try {
      // Coverage only applies to in-person lessons; turning them off clears it.
      const coverage = form.in_person
        ? await (async () => {
            const all = await fetchLocalities();
            const base = all.find((l) => l.id === form.base_locality_id);
            return {
              base_locality_id: form.base_locality_id,
              radius_km: form.radius_km,
              at_home: form.at_home,
              ...pruneCoverageEdits(form, base, form.radius_km, all),
            };
          })()
        : { base_locality_id: null, radius_km: null, at_home: false, extra_locality_ids: [], excluded_locality_ids: [] };
      await saveTutor(
        userId,
        {
          display_name: form.display_name.trim(),
          bio: form.bio.trim(),
          subjects: form.subjects,
          levels: form.levels,
          bagrut_units: pruneBagrutUnits(form.bagrut_units, form.subjects, form.levels) ?? [],
          regions: form.regions,
          online: form.online,
          in_person: form.in_person,
          // Kept only while the pro works in a category with the gender filter.
          gender: asksGender(form.subjects) ? form.gender : null,
          ...coverage,
          ...contact,
        },
        { payment_url, accepts_bit, accepts_paybox, accepts_cash, payment_phone },
      );
      setPaymentLinkOpen(!!payment_url);
      setForm((f) =>
        f
          ? {
              ...f,
              ...coverage,
              payment_url: payment_url ?? '',
              accepts_bit,
              accepts_paybox,
              accepts_cash,
              payment_phone: payment_phone ? formatIsraeliPhone(payment_phone) : '',
              phone: contact.phone ? formatIsraeliPhone(contact.phone) : '',
              email: contact.email ?? '',
              whatsapp: contact.whatsapp && contact.whatsapp !== contact.phone ? formatIsraeliPhone(contact.whatsapp) : '',
              whatsapp_same: contact.whatsapp === contact.phone,
            }
          : f,
      );
      setStatus((s) => s ?? 'pending');
      // The row exists now, so the photo can go up. uploadAvatar removes a
      // first upload again if pointing photo_url at it fails: no orphan file.
      // A failed upload keeps the draft, so the next save retries it.
      let photoFailed = false;
      if (draftPhoto) {
        try {
          setPhotoUrl(await uploadAvatar(userId, draftPhoto.jpeg));
          setDraftPhoto(null);
        } catch {
          photoFailed = true;
        }
      }
      if (isNew) setCreated(true);
      if (photoFailed) setError(PHOTO_NOT_UPLOADED);
      setSaved(!photoFailed);
      await refreshRole();
    } catch {
      setError('השמירה נכשלה. בדקו את הפרטים ונסו שוב.');
    } finally {
      setBusy(false);
    }
  }

  const linkOpen = paymentLinkOpen || !!fieldErrors.payment_url;
  return (
    <Shell
      status={status}
      footer={<Button title={status ? 'שמירה' : 'שליחה לאישור'} onPress={submit} busy={busy} block />}>
      {status ? (
        <>
          <Banner tone={STATUS_TONE[status]} message={STATUS_COPY[status]} />
          {status === 'rejected' ? (
            <Link href="/contact" style={ui.link}>
              פנייה למנהל האתר
            </Link>
          ) : null}
          {created ? <NextSteps hasPhoto={photoUrl !== null} /> : null}
        </>
      ) : (
        <>
          <Banner tone="info" message="כל פרופיל מקצועי נבדק ומאושר ידנית לפני שהוא מוצג באתר." />
          <LinkCard
            title="הצטרפות מהירה בארבעה צעדים"
            hint="לבעלי מקצוע בספורט, במוזיקה ובלימודים: שירותים, שעות וקישור לשיתוף מתבנית מוכנה"
            onPress={() => router.push('/become-pro')}
          />
        </>
      )}
      <Enter>
        <Section
          title="עליך"
          hint={status ? undefined : 'אחרי השמירה מגדירים שעות פעילות, סוגי שיעורים ומחירים.'}>
          <Field label="שם לתצוגה" value={form.display_name} onChangeText={update('display_name')} maxLength={80} />
          <PhotoPicker
            userId={userId}
            name={form.display_name}
            photoUrl={photoUrl}
            onChange={(url) => {
              setPhotoUrl(url);
              setDraftPhoto(null);
            }}
            draft={draftPhoto}
            onDraftChange={status ? undefined : setDraftPhoto}
          />
          <Field label="קצת עליי" value={form.bio} onChangeText={update('bio')} multiline maxLength={2000} />
          {asksGender(form.subjects) ? <GenderChoice value={form.gender} onChange={update('gender')} /> : null}
        </Section>
      </Enter>
      <Enter index={1}>
        <Section title="מה מלמדים" hint="אפשר לבחור מכמה תחומים.">
          <SubjectGroup
            title="לימודים"
            count={valuesIn(form.subjects, SUBJECTS).length}
            open={openGroups.study}
            onToggle={() => setOpenGroups((g) => ({ ...g, study: !g.study }))}>
            <MultiSelect
              label="מקצועות"
              options={SUBJECTS}
              value={valuesIn(form.subjects, SUBJECTS)}
              onChange={(next) => {
                const subjects = replaceGroup(form.subjects, SUBJECTS, next);
                patch({
                  subjects,
                  bagrut_units: pruneBagrutUnits(form.bagrut_units, subjects, form.levels) ?? [],
                });
              }}
            />
            <MultiSelect
              label="שלבים"
              options={LEVELS}
              value={valuesIn(form.levels, LEVELS)}
              onChange={(next) => {
                const levels = replaceGroup(form.levels, LEVELS, next);
                patch({
                  levels,
                  bagrut_units: pruneBagrutUnits(form.bagrut_units, form.subjects, levels) ?? [],
                });
              }}
            />
            <BagrutUnitsPicker
              subjects={valuesIn(form.subjects, SUBJECTS)}
              levels={valuesIn(form.levels, LEVELS)}
              value={form.bagrut_units}
              onChange={update('bagrut_units')}
            />
          </SubjectGroup>
          <SubjectGroup
            title="כלי נגינה"
            count={valuesIn(form.subjects, MUSIC_SUBJECTS).length}
            open={openGroups.music}
            onToggle={() => setOpenGroups((g) => ({ ...g, music: !g.music }))}>
            <MultiSelect
              label="כלי נגינה"
              options={MUSIC_SUBJECTS}
              value={valuesIn(form.subjects, MUSIC_SUBJECTS)}
              onChange={(next) => update('subjects')(replaceGroup(form.subjects, MUSIC_SUBJECTS, next))}
            />
            <MultiSelect
              label="רמות נגינה"
              options={MUSIC_LEVELS}
              value={valuesIn(form.levels, MUSIC_LEVELS)}
              onChange={(next) => update('levels')(replaceGroup(form.levels, MUSIC_LEVELS, next))}
            />
          </SubjectGroup>
          <SubjectGroup
            title={DOMAINS.fitness}
            count={valuesIn(form.subjects, FITNESS_SUBJECTS).length}
            open={openGroups.fitness}
            onToggle={() => setOpenGroups((g) => ({ ...g, fitness: !g.fitness }))}>
            <MultiSelect
              label="תחומי אימון"
              options={FITNESS_SUBJECTS}
              groups={FITNESS_SUBJECT_GROUPS}
              value={valuesIn(form.subjects, FITNESS_SUBJECTS)}
              onChange={(next) => update('subjects')(replaceGroup(form.subjects, FITNESS_SUBJECTS, next))}
            />
            <MultiSelect
              label="למי"
              options={FITNESS_LEVELS}
              value={valuesIn(form.levels, FITNESS_LEVELS)}
              onChange={(next) => update('levels')(replaceGroup(form.levels, FITNESS_LEVELS, next))}
            />
          </SubjectGroup>
        </Section>
      </Enter>
      <Enter index={2}>
        <Section title="איפה מלמדים" hint="תלמידים מוצאים אותך לפי היישוב שלהם.">
          <LocalityCoverage
            value={form}
            onChange={patch}
            error={form.in_person && form.base_locality_id == null && error ? 'יש לבחור יישוב בסיס' : null}
          />
        </Section>
      </Enter>
      <Enter index={3}>
        <Section title="פרטי קשר (יוצגו לכולם אחרי האישור)" hint="יש להזין לפחות טלפון או מייל.">
          <Field
            label="טלפון נייד"
            value={form.phone}
            onChangeText={update('phone')}
            inputMode="tel"
            placeholder="050-1234567"
            error={fieldErrors.phone}
            style={styles.ltr}
          />
          <Checkbox label="זה גם מספר הוואטסאפ שלי" value={form.whatsapp_same} onChange={update('whatsapp_same')} />
          {form.whatsapp_same ? null : (
            <Field
              label="וואטסאפ"
              value={form.whatsapp}
              onChangeText={update('whatsapp')}
              inputMode="tel"
              placeholder="050-1234567"
              error={fieldErrors.whatsapp}
              style={styles.ltr}
            />
          )}
          <Field
            label="מייל (לא חובה)"
            value={form.email}
            onChangeText={update('email')}
            inputMode="email"
            autoCapitalize="none"
            error={fieldErrors.email}
            style={styles.ltr}
          />
          {fieldErrors.contact ? (
            <Text role="alert" accessibilityLiveRegion="polite" style={styles.fieldError}>
              {fieldErrors.contact}
            </Text>
          ) : null}
        </Section>
      </Enter>
      <Enter index={4}>
        <Section title="קבלת תשלום (לא חובה)" hint="יוצג רק לתלמידים שהשיעור שלהם אושר.">
          <Checkbox label="Bit" value={form.accepts_bit} onChange={update('accepts_bit')} />
          <Checkbox label="PayBox" value={form.accepts_paybox} onChange={update('accepts_paybox')} />
          <Checkbox label="מזומן" value={form.accepts_cash} onChange={update('accepts_cash')} />
          {form.accepts_bit || form.accepts_paybox ? (
            <Field
              label="מספר נייד לקבלת תשלום"
              value={form.payment_phone}
              onChangeText={update('payment_phone')}
              inputMode="tel"
              placeholder="050-1234567"
              error={fieldErrors.payment_phone}
              style={styles.ltr}
            />
          ) : null}
          <PressableScale
            accessibilityRole="button"
            aria-expanded={linkOpen}
            accessibilityLabel={linkOpen ? 'הסתרת שדה קישור תשלום' : 'יש קישור תשלום? להוספה'}
            onPress={() => setPaymentLinkOpen((open) => !open)}
            style={styles.groupHeader}>
            <Text style={styles.groupTitle}>{linkOpen ? 'קישור תשלום' : 'יש קישור תשלום? להוספה'}</Text>
            <Text style={styles.groupChevron}>{linkOpen ? '▴' : '▾'}</Text>
          </PressableScale>
          {linkOpen ? (
            <Field
              label="קישור לתשלום (לא חובה)"
              value={form.payment_url}
              onChangeText={update('payment_url')}
              autoCapitalize="none"
              inputMode="url"
              placeholder="https://"
              error={fieldErrors.payment_url}
              style={styles.ltr}
            />
          ) : null}
        </Section>
      </Enter>
      {error ? <Banner tone="danger" message={error} /> : null}
      {saved ? (
        <AutoHideNotice onHide={() => setSaved(false)}>
          <Banner tone="success" message="נשמר." />
        </AutoHideNotice>
      ) : null}
    </Shell>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  ltr: { textAlign: 'left' },
  fieldError: { ...type.caption, fontSize: 13, color: colors.danger },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  photoActions: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  groupHeader: {
    minHeight: 44,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupTitle: { ...type.label, color: colors.text },
  groupChevron: { ...type.label, color: colors.muted },
  bagrutRow: { gap: space.xs },
  bagrutSubject: { ...type.small, color: colors.muted },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepMark: { ...type.label, width: 20, textAlign: 'center' },
  stepDone: { color: colors.success },
  stepMissing: { color: colors.danger },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, alignSelf: 'flex-start' },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: radius.sm - 2,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkMark: { ...type.label, color: colors.onPrimary },
});
