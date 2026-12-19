import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Field } from '@/components/Field';
import { GenderChoice } from '@/components/GenderChoice';
import { DomainIcon } from '@/components/FilterSheet';
import { LocalityCoverage, type Coverage } from '@/components/LocalityCoverage';
import { PackageFields } from '@/components/PackageFields';
import { PressableScale } from '@/components/PressableScale';
import { ScreenShell } from '@/components/ScreenShell';
import { ServiceMinutesField } from '@/components/ServiceMinutesField';
import { ShareProfileCard } from '@/components/ShareProfileCard';
import { Banner, GroupLabel, Section } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { ErrorState, LoadingState } from '@/components/States';
import { colors, fonts, radius, space, type, ui } from '@/components/theme';
import { addLessonType, addRule, fetchLocalities, getCalendar, getTutor, saveTutor, uploadAvatar } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AvatarError, chooseAvatar, type PickedAvatar } from '@/lib/avatar';
import {
  accountDisplayName,
  asksGender,
  CATEGORY_TEMPLATES,
  digitsOnly,
  DOMAIN_KEYS,
  DOMAINS,
  FITNESS_SUBJECT_GROUPS,
  approvalUpdateMessage,
  levelsOf,
  customServiceStarted,
  packageColumns,
  parseCustomService,
  parseDomain,
  parsePackage,
  parsePrice,
  accountPhoneField,
  parseTutorContact,
  presetRules,
  servicePriceSummary,
  serviceFormTitle,
  bagrutSubjectsWithUnitChoice,
  bagrutUnitOptions,
  bagrutUnitToken,
  pruneBagrutUnits,
  pruneCoverageEdits,
  shareMessage,
  shortTutorUrl,
  subjectLevelError,
  subjectsOf,
  toggleBagrutUnit,
  teachingModeError,
  type ContactErrors,
  type Domain,
  type TutorGender,
} from '@/lib/domain';
import { useAccount } from '@/lib/account';
import { backStaysInWizard } from '@/lib/tutorJoin';
import { publicBase, usePublicOrigin } from '@/lib/publicUrl';

const STEPS = ['מה', 'איפה', 'שירותים ושעות', 'תמונה וקשר'] as const;
const PRICE_MAX = 100000;

type Service = { name: string; minutes: number; price: string; on: boolean; packageSessions: string; packagePrice: string };

type Draft = Coverage & {
  domains: Domain[];
  subjects: string[];
  levels: string[];
  bagrut_units: string[];
  services: Service[];
  hours: string[];
  display_name: string;
  bio: string;
  phone: string;
  email: string;
  whatsapp: string;
  whatsapp_same: boolean;
  gender: TutorGender | null;
};

const EMPTY: Draft = {
  domains: [],
  subjects: [],
  levels: [],
  bagrut_units: [],
  services: [],
  hours: [],
  display_name: '',
  bio: '',
  online: false,
  in_person: false,
  at_home: false,
  base_locality_id: null,
  radius_km: null,
  extra_locality_ids: [],
  excluded_locality_ids: [],
  phone: '',
  email: '',
  whatsapp: '',
  whatsapp_same: true,
  gender: null,
};

const EMPTY_CUSTOM = { name: '', minutes: '60', price: '', packageSessions: '', packagePrice: '' };

function templateServices(domain: Domain): Service[] {
  return CATEGORY_TEMPLATES[domain].services.map((s) => ({
    name: s.name,
    minutes: s.minutes,
    price: String(s.price_ils),
    on: true,
    packageSessions: '',
    packagePrice: '',
  }));
}

// Toggle a category. Adding one keeps the others and adds that category's services.
// Removing one drops its subjects and levels, and leaves the services for the pro to edit.
function toggleCategory(d: Draft, domain: Domain): Draft {
  if (d.domains.includes(domain)) {
    const domains = d.domains.filter((x) => x !== domain);
    const subjects = d.subjects.filter((s) => !subjectsOf(domain).includes(s));
    const levels = d.levels.filter((l) => domains.some((x) => levelsOf(x).includes(l)));
    return {
      ...d,
      domains,
      subjects,
      levels,
      bagrut_units: pruneBagrutUnits(d.bagrut_units, subjects, levels) ?? [],
    };
  }
  const domains = DOMAIN_KEYS.filter((x) => x === domain || d.domains.includes(x));
  const names = new Set(d.services.map((s) => s.name));
  const added = templateServices(domain).filter((s) => !names.has(s.name));
  const hours = d.domains.length === 0 ? [CATEGORY_TEMPLATES[domain].hours[0].key] : d.hours;
  return { ...d, domains, services: [...d.services, ...added], hours };
}

function withCategory(d: Draft, domain: Domain): Draft {
  return toggleCategory({ ...d, domains: [], subjects: [], levels: [], bagrut_units: [], services: [], hours: [] }, domain);
}

function servicePrice(s: Service): number | null {
  return parsePrice(s.price, PRICE_MAX);
}

// Hebrew error for the step, or null when it may move on.

function BagrutUnitsPicker({
  subjects,
  value,
  onChange,
}: {
  subjects: string[];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const rows = bagrutSubjectsWithUnitChoice(subjects);
  if (rows.length === 0) return null;
  return (
    <>
      <GroupLabel>יחידות לימוד</GroupLabel>
      {rows.map((subject) => (
        <View key={subject} style={styles.group}>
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
    </>
  );
}

function stepError(step: number, d: Draft): string | null {
  if (step === 0) {
    if (d.domains.length === 0) return 'יש לבחור קטגוריה';
    return subjectLevelError(d.subjects, d.levels);
  }
  if (step === 1) return teachingModeError(d);
  if (step === 2) {
    const on = d.services.filter((s) => s.on);
    if (on.length === 0) return 'יש להשאיר לפחות שירות אחד';
    if (new Set(on.map((s) => s.name.trim())).size !== on.length) return 'כבר יש שירות בשם הזה';
    if (on.some((s) => servicePrice(s) === null)) return 'יש להזין מחיר בשקלים לכל שירות';
    for (const s of on) {
      const pkg = parsePackage(s.packageSessions, s.packagePrice);
      if (pkg && 'error' in pkg) return pkg.error;
    }
    if (d.hours.length === 0) return 'יש לבחור לפחות טווח שעות אחד';
    return null;
  }
  if (!d.display_name.trim()) return 'יש להזין שם';
  return null;
}

export default function BecomePro() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <Shell>
        <LoadingState label="טוענים" sections={2} />
      </Shell>
    );
  }
  if (!session) {
    return (
      <Shell>
        <SignInPrompt message="כדי להצטרף יש להתחבר." next="/become-pro" />
      </Shell>
    );
  }
  // Keyed by user so switching accounts drops the previous draft.
  return <Wizard key={session.user.id} userId={session.user.id} accountPhone={session.user.phone ?? null} />;
}

function Shell({ subtitle, footer, children }: { subtitle?: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <ScreenShell title="הצטרפות בעלי מקצוע" subtitle={subtitle} footer={footer}>
      {children}
    </ScreenShell>
  );
}

function Wizard({ userId, accountPhone }: { userId: string; accountPhone: string | null }) {
  const { c } = useLocalSearchParams<{ c?: string }>();
  const { refreshRole } = useAuth();
  const [phase, setPhase] = useState<'checking' | 'ready' | 'failed' | 'done'>('checking');
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(() => ({ ...EMPTY, phone: accountPhoneField(accountPhone) }));
  const [custom, setCustom] = useState(EMPTY_CUSTOM);
  const [customError, setCustomError] = useState<string | null>(null);
  const [openPackages, setOpenPackages] = useState<Record<string, boolean>>({});
  const [customPackage, setCustomPackage] = useState(false);
  // The add-service form and the bio stay closed until asked for.
  const [customOpen, setCustomOpen] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);
  const [photo, setPhoto] = useState<PickedAvatar | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [contactErrors, setContactErrors] = useState<ContactErrors>({});
  const [busy, setBusy] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // A link like /become-pro?c=fitness starts on that category.
  const linkDomain = parseDomain(c);
  // The name given at sign-up is the display name until edited, so it is not asked twice.
  const accountName = accountDisplayName(useAccount().account);
  const [nameEdited, setNameEdited] = useState(false);

  usePreventRemove(backStaysInWizard(Platform.OS, phase, step), () => {
    setError(null);
    setStep((s) => s - 1);
  });

  // An existing profile is edited on become-tutor.
  useEffect(() => {
    let active = true;
    getTutor(userId).then(
      (tutor) => {
        if (!active) return;
        if (tutor) {
          router.replace('/become-tutor');
          return;
        }
        if (linkDomain) setDraft((d) => (d.domains.length ? d : withCategory(d, linkDomain)));
        setPhase('ready');
      },
      () => active && setPhase('failed'),
    );
    return () => {
      active = false;
    };
  }, [userId, linkDomain, attempt]);

  if (phase === 'checking') {
    return (
      <Shell>
        <LoadingState label="טוענים" sections={2} />
      </Shell>
    );
  }
  if (phase === 'failed') {
    return (
      <Shell>
        <ErrorState
          message="לא הצלחנו לטעון את הפרופיל"
          onRetry={() => {
            setPhase('checking');
            setAttempt((n) => n + 1);
          }}
        />
      </Shell>
    );
  }
  if (phase === 'done' && draft.domains[0]) {
    return (
      <Done
        userId={userId}
        domain={draft.domains[0]}
        photoFailed={photoFailed}
        hasEmail={draft.email.trim().length > 0}
      />
    );
  }

  const named: Draft = { ...draft, display_name: nameEdited ? draft.display_name : (accountName ?? '') };
  const patch = (changes: Partial<Draft>) => {
    setError(null);
    setDraft((d) => ({ ...d, ...changes }));
  };
  const domains = draft.domains;
  const terms = CATEGORY_TEMPLATES[domains.length === 1 ? domains[0] : 'academic'].terms;
  const toggleIn = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const setSubjects = (subjects: string[]) =>
    patch({ subjects, bagrut_units: pruneBagrutUnits(draft.bagrut_units, subjects, draft.levels) ?? [] });

  // Adds the custom-service form onto the list, or returns a Hebrew error.
  function addedCustom(services: Service[]): { services: Service[] } | { error: string } {
    const parsed = parseCustomService(custom, PRICE_MAX);
    if ('error' in parsed) return parsed;
    const pkg = parsePackage(custom.packageSessions, custom.packagePrice);
    if (pkg && 'error' in pkg) return pkg;
    if (services.some((s) => s.on && s.name.trim() === parsed.name)) return { error: 'כבר יש שירות בשם הזה' };
    return {
      services: [
        ...services,
        {
          name: parsed.name,
          minutes: parsed.minutes,
          price: String(parsed.price),
          on: true,
          packageSessions: custom.packageSessions,
          packagePrice: custom.packagePrice,
        },
      ],
    };
  }

  function addCustom() {
    const result = addedCustom(draft.services);
    if ('error' in result) {
      setCustomError(result.error);
      setError(result.error);
      return;
    }
    patch({ services: result.services });
    setCustom(EMPTY_CUSTOM);
    setCustomError(null);
  }

  async function submit() {
    const invalid = stepError(3, named);
    const contact = parseTutorContact(draft);
    setContactErrors('errors' in contact ? contact.errors : {});
    setError(invalid ?? ('errors' in contact ? 'יש לתקן את השדות המסומנים' : null));
    if (invalid || 'errors' in contact || draft.domains.length === 0) return;
    setBusy(true);
    try {
      const coverage = draft.in_person
        ? await (async () => {
            const all = await fetchLocalities();
            const base = all.find((l) => l.id === draft.base_locality_id);
            return {
              base_locality_id: draft.base_locality_id,
              radius_km: draft.radius_km,
              at_home: draft.at_home,
              ...pruneCoverageEdits(draft, base, draft.radius_km, all),
            };
          })()
        : { base_locality_id: null, radius_km: null, at_home: false, extra_locality_ids: [], excluded_locality_ids: [] };
      // No payment method is asked for; the tutor may add one later on become-tutor.
      await saveTutor(
        userId,
        {
          display_name: named.display_name.trim(),
          bio: draft.bio.trim(),
          subjects: draft.subjects,
          levels: draft.levels,
          bagrut_units: pruneBagrutUnits(draft.bagrut_units, draft.subjects, draft.levels) ?? [],
          regions: [],
          online: draft.online,
          in_person: draft.in_person,
          gender: asksGender(draft.subjects) ? draft.gender : null,
          ...coverage,
          ...contact.values,
        },
        { payment_url: null, payment_phone: null, accepts_bit: false, accepts_paybox: false, accepts_cash: false },
      );
      // A retry after a partial failure adds only what is still missing.
      const calendar = await getCalendar(userId);
      const have = new Set(calendar.lessonTypes.map((t) => t.name));
      for (const s of draft.services) {
        if (!s.on || have.has(s.name.trim())) continue;
        const pkg = parsePackage(s.packageSessions, s.packagePrice);
        await addLessonType({
          tutor_id: userId,
          name: s.name.trim(),
          minutes: s.minutes,
          price_ils: servicePrice(s) as number,
          ...packageColumns(pkg && !('error' in pkg) ? pkg : null),
        });
      }
      const ruleKey = (r: { weekday: number; start_min: number; end_min: number }) =>
        `${r.weekday}:${r.start_min}:${r.end_min}`;
      const haveRules = new Set(calendar.rules.map(ruleKey));
      for (const rule of presetRules(draft.hours, draft.domains.flatMap((d) => CATEGORY_TEMPLATES[d].hours))) {
        if (!haveRules.has(ruleKey(rule))) await addRule({ tutor_id: userId, ...rule });
      }
      let failed = false;
      if (photo) {
        try {
          await uploadAvatar(userId, photo.jpeg);
        } catch {
          failed = true;
        }
      }
      await refreshRole();
      setPhotoFailed(failed);
      setPhase('done');
    } catch {
      setError('השליחה נכשלה. בדקו את הפרטים ונסו שוב.');
    } finally {
      setBusy(false);
    }
  }

  const next = () => {
    let current = draft;
    if (step === 2 && customServiceStarted(custom)) {
      const result = addedCustom(draft.services);
      if ('error' in result) {
        setCustomError(result.error);
        setError(result.error);
        return;
      }
      current = { ...draft, services: result.services };
      setDraft(current);
      setCustom(EMPTY_CUSTOM);
      setCustomError(null);
    }
    const invalid = stepError(step, current);
    setError(invalid);
    if (!invalid) setStep((s) => s + 1);
  };
  const back = () => {
    setError(null);
    setStep((s) => s - 1);
  };
  const last = step === STEPS.length - 1;

  return (
    <Shell
      subtitle={`צעד ${step + 1} מתוך ${STEPS.length}`}
      footer={
        <View style={styles.footer}>
          {step > 0 ? <Button title="הקודם" variant="ghost" onPress={back} /> : null}
          <View style={styles.footerMain}>
            <Button title={last ? 'שליחה לאישור' : 'הבא'} onPress={last ? submit : next} busy={busy} block />
          </View>
        </View>
      }>
      <Progress step={step} />
      {step === 0 ? (
        <Section title="במה עוסקים?">
          <View accessibilityLabel="קטגוריה" style={styles.tiles}>
            {DOMAIN_KEYS.map((d) => {
              const selected = domains.includes(d);
              return (
                <PressableScale
                  key={d}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  aria-checked={selected}
                  accessibilityLabel={DOMAINS[d]}
                  onPress={() => {
                    setDraft((x) => toggleCategory(x, d));
                    setError(null);
                  }}
                  style={[styles.tile, selected && styles.tileSelected]}>
                  <DomainIcon domain={d} selected={selected} />
                  <Text style={[styles.tileLabel, selected && styles.tileLabelSelected]}>{DOMAINS[d]}</Text>
                  <Text style={styles.tileHint}>{CATEGORY_TEMPLATES[d].hint}</Text>
                </PressableScale>
              );
            })}
          </View>
          {domains.length > 0 ? (
            <>
              {domains.map((domain) => (
                <View key={domain} style={styles.group}>
                  <GroupLabel>{domain === 'fitness' ? 'תחומי אימון' : domain === 'music' ? 'כלי נגינה' : 'מקצועות'}</GroupLabel>
                  {domain === 'fitness' ? (
                    FITNESS_SUBJECT_GROUPS.map((group) => (
                      <View key={group.label} style={styles.group}>
                        <GroupLabel>{group.label}</GroupLabel>
                        <View style={ui.row}>
                          {group.subjects.map((s) => (
                            <Chip
                              key={s}
                              label={s}
                              selected={draft.subjects.includes(s)}
                              onPress={() => setSubjects(toggleIn(draft.subjects, s))}
                            />
                          ))}
                        </View>
                      </View>
                    ))
                  ) : (
                    <View style={ui.row}>
                      {subjectsOf(domain).map((s) => (
                        <Chip
                          key={s}
                          label={s}
                          selected={draft.subjects.includes(s)}
                          onPress={() => setSubjects(toggleIn(draft.subjects, s))}
                        />
                      ))}
                    </View>
                  )}
                </View>
              ))}
              {domains.map((domain) => (
                <View key={`levels-${domain}`} style={styles.group}>
                  <GroupLabel>{domain === 'fitness' ? 'למי' : domain === 'music' ? 'רמות' : 'שלבים'}</GroupLabel>
                  <View style={ui.row}>
                    {levelsOf(domain).map((l) => (
                      <Chip
                        key={l}
                        label={l}
                        selected={draft.levels.includes(l)}
                        onPress={() => {
                          const levels = toggleIn(draft.levels, l);
                          patch({ levels, bagrut_units: pruneBagrutUnits(draft.bagrut_units, draft.subjects, levels) ?? [] });
                        }}
                      />
                    ))}
                  </View>
                  {domain === 'academic' && draft.levels.includes('בגרויות') ? (
                    <BagrutUnitsPicker
                      subjects={draft.subjects}
                      value={draft.bagrut_units}
                      onChange={(bagrut_units) => patch({ bagrut_units })}
                    />
                  ) : null}
                </View>
              ))}
            </>
          ) : null}
        </Section>
      ) : null}
      {step === 1 ? (
        <Section title={`איפה ה${terms.sessions}?`}>
          <LocalityCoverage
            value={draft}
            onChange={patch}
            terms={terms}
            error={draft.in_person && draft.base_locality_id == null && error ? 'יש לבחור יישוב בסיס' : null}
          />
        </Section>
      ) : null}
      {step === 2 ? (
        <>
          <Section title="שעות פעילות">
            <View style={ui.row}>
              {[...new Map(domains.flatMap((d) => CATEGORY_TEMPLATES[d].hours).map((h) => [h.key, h])).values()].map((h) => (
                <Chip
                  key={h.key}
                  label={h.label}
                  selected={draft.hours.includes(h.key)}
                  onPress={() => patch({ hours: toggleIn(draft.hours, h.key) })}
                />
              ))}
            </View>
          </Section>
          <Section title="שירותים">
            {draft.services.map((s, i) => (
              <View key={`${s.name}-${i}`} style={[styles.service, !s.on && styles.serviceOff]}>
                <View style={styles.serviceHead}>
                  <Text style={styles.serviceName}>
                    {s.name} · {s.minutes} דק׳
                  </Text>
                  <Button
                    title={s.on ? 'הסרה' : 'החזרה'}
                    accessibilityLabel={`${s.on ? 'הסרה' : 'החזרה'}: ${s.name}`}
                    variant="ghost"
                    onPress={() =>
                      patch({ services: draft.services.map((x, j) => (j === i ? { ...x, on: !x.on } : x)) })
                    }
                  />
                </View>
                {s.on ? (
                  <>
                    <Field
                      label={`מחיר בשקלים: ${s.name}`}
                      value={s.price}
                      onChangeText={(v) =>
                        patch({ services: draft.services.map((x, j) => (j === i ? { ...x, price: digitsOnly(v) } : x)) })
                      }
                      inputMode="numeric"
                      maxLength={6}
                      style={styles.ltr}
                    />
                    <PackageEditor
                      name={s.name}
                      sessions={s.packageSessions}
                      price={s.packagePrice}
                      open={!!openPackages[String(i)] || s.packageSessions.trim().length > 0 || s.packagePrice.trim().length > 0}
                      onOpen={() => setOpenPackages((current) => ({ ...current, [String(i)]: true }))}
                      onClose={() => {
                        setOpenPackages((current) => ({ ...current, [String(i)]: false }));
                        patch({
                          services: draft.services.map((x, j) =>
                            j === i ? { ...x, packageSessions: '', packagePrice: '' } : x,
                          ),
                        });
                      }}
                      onSessions={(packageSessions) =>
                        patch({ services: draft.services.map((x, j) => (j === i ? { ...x, packageSessions } : x)) })
                      }
                      onPrice={(packagePrice) =>
                        patch({ services: draft.services.map((x, j) => (j === i ? { ...x, packagePrice } : x)) })
                      }
                    />
                  </>
                ) : null}
              </View>
            ))}
            {customOpen ? (
            <View style={styles.custom}>
              <GroupLabel>{serviceFormTitle(domains.length === 1 ? domains[0] : null, false)}</GroupLabel>
              <Field
                label="שם השירות"
                value={custom.name}
                onChangeText={(name) => {
                  setCustomError(null);
                  setCustom((c) => ({ ...c, name }));
                }}
                maxLength={40}
              />
              <ServiceMinutesField
                value={custom.minutes}
                onChange={(minutes) => {
                  setCustomError(null);
                  setCustom((c) => ({ ...c, minutes }));
                }}
              />
              <Field
                label="מחיר (₪)"
                value={custom.price}
                onChangeText={(price) => {
                  setCustomError(null);
                  setCustom((c) => ({ ...c, price: digitsOnly(price) }));
                }}
                inputMode="numeric"
                maxLength={6}
                style={styles.ltr}
              />
              <PackageEditor
                sessions={custom.packageSessions}
                price={custom.packagePrice}
                open={customPackage}
                onOpen={() => setCustomPackage(true)}
                onClose={() => {
                  setCustomPackage(false);
                  setCustom((c) => ({ ...c, packageSessions: '', packagePrice: '' }));
                }}
                onSessions={(packageSessions) => {
                  setCustomError(null);
                  setCustom((c) => ({ ...c, packageSessions }));
                }}
                onPrice={(packagePrice) => {
                  setCustomError(null);
                  setCustom((c) => ({ ...c, packagePrice }));
                }}
              />
              {customError ? (
                <Text role="alert" accessibilityLiveRegion="polite" style={styles.fieldError}>
                  {customError}
                </Text>
              ) : null}
              <Button title="הוספה" accessibilityLabel={serviceFormTitle(domains.length === 1 ? domains[0] : null, false)} onPress={addCustom} />
            </View>
            ) : (
              <Button title={serviceFormTitle(domains.length === 1 ? domains[0] : null, false)} variant="secondary" onPress={() => setCustomOpen(true)} />
            )}
          </Section>
        </>
      ) : null}
      {step === 3 ? (
        <>
          <Section title="עליך">
            <Field
              label="שם לתצוגה"
              value={named.display_name}
              onChangeText={(display_name) => {
                setNameEdited(true);
                patch({ display_name });
              }}
              maxLength={80}
            />
            <PhotoChoice name={named.display_name} photo={photo} onChange={setPhoto} />
            {bioOpen || draft.bio ? (
              <Field
                label="כמה מילים עליך"
                value={draft.bio}
                onChangeText={(bio) => patch({ bio })}
                placeholder="ספרו בקצרה על הניסיון שלכם ועל הדרך שבה אתם עובדים"
                multiline
                maxLength={2000}
              />
            ) : (
              <Button title="הוספת כמה מילים עליך (לא חובה)" variant="ghost" onPress={() => setBioOpen(true)} />
            )}
            {asksGender(draft.subjects) ? (
              <GenderChoice value={draft.gender} onChange={(gender) => patch({ gender })} />
            ) : null}
          </Section>
          <Section title="פרטי קשר (יוצגו לכולם אחרי האישור)">
            <Field
              label="טלפון נייד"
              value={draft.phone}
              onChangeText={(phone) => patch({ phone })}
              inputMode="tel"
              placeholder="050-1234567"
              error={contactErrors.phone}
              style={styles.ltr}
            />
            <Chip
              label="זה גם מספר הוואטסאפ שלי"
              selected={draft.whatsapp_same}
              onPress={() => patch({ whatsapp_same: !draft.whatsapp_same })}
            />
            {draft.whatsapp_same ? null : (
              <Field
                label="וואטסאפ (לא חובה)"
                value={draft.whatsapp}
                onChangeText={(whatsapp) => patch({ whatsapp })}
                inputMode="tel"
                placeholder="050-1234567"
                error={contactErrors.whatsapp}
                style={styles.ltr}
              />
            )}
            <Field
              label="מייל (לא חובה)"
              value={draft.email}
              onChangeText={(email) => patch({ email })}
              inputMode="email"
              autoCapitalize="none"
              error={contactErrors.email}
              style={styles.ltr}
            />
            {contactErrors.contact ? (
              <Text role="alert" accessibilityLiveRegion="polite" style={styles.fieldError}>
                {contactErrors.contact}
              </Text>
            ) : null}
          </Section>
          <Preview draft={named} photo={photo} />
          <Banner tone="info" message="כל פרופיל נבדק ומאושר ידנית לפני שהוא מוצג באתר. אמצעי תשלום אפשר להוסיף אחר כך, לא חובה." />
        </>
      ) : null}
      {error ? <Banner tone="danger" message={error} /> : null}
    </Shell>
  );
}

function Progress({ step }: { step: number }) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`צעד ${step + 1} מתוך ${STEPS.length}`}
      style={styles.progress}>
      {STEPS.map((label, i) => (
        <View key={label} style={[styles.progressBar, i <= step && styles.progressBarOn]} />
      ))}
    </View>
  );
}

function PhotoChoice({
  name,
  photo,
  onChange,
}: {
  name: string;
  photo: PickedAvatar | null;
  onChange: (p: PickedAvatar | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function pick() {
    setBusy(true);
    setError(null);
    try {
      const picked = await chooseAvatar();
      if (picked) onChange(picked);
    } catch (e) {
      setError(e instanceof AvatarError ? e.message : 'בחירת התמונה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.group}>
      <GroupLabel>תמונת פרופיל (לא חובה)</GroupLabel>
      <View style={styles.photoRow}>
        <Avatar name={name || '?'} uri={photo?.uri ?? null} size={72} />
        <Button title={photo ? 'החלפת תמונה' : 'בחירת תמונה'} variant="secondary" onPress={pick} busy={busy} />
        {photo ? <Button title="הסרה" variant="ghost" onPress={() => onChange(null)} /> : null}
      </View>
      {error ? <Banner tone="danger" message={error} /> : null}
    </View>
  );
}

// "כך הלקוחות רואים אותך": the card shape of the search results.
function Preview({ draft, photo }: { draft: Draft; photo: PickedAvatar | null }) {
  const priced = draft.services.flatMap((s) => {
    const price = s.on ? servicePrice(s) : null;
    return price === null ? [] : [{ name: s.name, minutes: s.minutes, price_ils: price }];
  });
  const preview = servicePriceSummary(priced);
  return (
    <Section title="כך הלקוחות רואים אותך">
      <View style={styles.preview}>
        <Avatar name={draft.display_name || '?'} uri={photo?.uri ?? null} size={56} />
        <View style={styles.previewText}>
          <Text style={styles.previewName}>{draft.display_name.trim() || 'השם שלך'}</Text>
          <Text style={ui.muted} numberOfLines={1}>
            {draft.subjects.slice(0, 2).join(' · ')}
          </Text>
          {preview ? <Text style={styles.previewPrice}>{preview.headline}</Text> : null}
          {preview?.from ? <Text style={ui.muted}>{preview.from}</Text> : null}
        </View>
      </View>
      {draft.bio.trim() ? (
        <Text style={ui.text} numberOfLines={3}>
          {draft.bio.trim()}
        </Text>
      ) : null}
    </Section>
  );
}

function PackageEditor({
  name,
  sessions,
  price,
  open,
  onOpen,
  onClose,
  onSessions,
  onPrice,
}: {
  name?: string;
  sessions: string;
  price: string;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSessions: (value: string) => void;
  onPrice: (value: string) => void;
}) {
  if (!open) {
    return (
      <Button
        title="הוספת כרטיסייה"
        accessibilityLabel={name ? `הוספת כרטיסייה: ${name}` : 'הוספת כרטיסייה'}
        variant="ghost"
        onPress={onOpen}
      />
    );
  }
  return (
    <>
      <PackageFields name={name} sessions={sessions} price={price} onSessions={onSessions} onPrice={onPrice} />
      <Button
        title="ביטול"
        accessibilityLabel={name ? `ביטול כרטיסייה: ${name}` : 'ביטול כרטיסייה'}
        variant="ghost"
        onPress={onClose}
      />
    </>
  );
}

function Done({
  userId,
  domain,
  photoFailed,
  hasEmail,
}: {
  userId: string;
  domain: Domain;
  photoFailed: boolean;
  hasEmail: boolean;
}) {
  const origin = usePublicOrigin();
  const url = origin ? shortTutorUrl(origin, publicBase(), userId) : null;

  // No sticky footer here: "סיום" comes after the QR code, so nothing covers it.
  return (
    <Shell subtitle="נשלח לאישור">
      <Banner tone="success" message={approvalUpdateMessage(hasEmail)} />
      {hasEmail ? null : (
        <Button title="הוספת מייל" variant="secondary" onPress={() => router.push('/profile')} />
      )}
      {photoFailed ? (
        <Banner tone="warning" message="התמונה לא הועלתה. אפשר להוסיף אותה מעריכת הפרופיל." />
      ) : null}
      {url ? (
        <ShareProfileCard
          title="הקישור לדף שלך"
          url={url}
          message={shareMessage(domain, url)}
          qrOpen
        />
      ) : null}
      <Button title="סיום" onPress={() => router.replace('/dashboard')} block />
    </Shell>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  footerMain: { flex: 1 },
  progress: { flexDirection: 'row', gap: space.xs },
  progressBar: { flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.border },
  progressBarOn: { backgroundColor: colors.primary },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    flexGrow: 1,
    flexBasis: 100,
    minHeight: 104,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    gap: 2,
  },
  tileSelected: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  tileLabel: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  tileLabelSelected: { color: colors.primary },
  tileHint: { ...type.caption, color: colors.muted },
  service: { gap: space.xs, paddingBottom: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  custom: {
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  serviceOff: { opacity: 0.6 },
  serviceHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  serviceName: { ...type.label, color: colors.text, flex: 1 },
  ltr: { textAlign: 'left' },
  group: { gap: space.sm },
  bagrutSubject: { ...type.small, color: colors.muted },
  photoRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.md },
  fieldError: { ...type.caption, fontSize: 13, color: colors.danger },
  preview: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  previewText: { flex: 1, gap: 2 },
  previewName: { ...type.label, fontWeight: fonts.bold, color: colors.text },
  previewPrice: { ...type.small, fontWeight: fonts.medium, color: colors.primary },
});
