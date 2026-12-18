import { AnimatedCount } from '@/components/AnimatedCount';
import { Icon, type IconName } from '@/components/Icon';
import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  addDays,
  bagrutSubjectsWithUnitChoice,
  bagrutUnitOptions,
  bagrutUnitToken,
  CATEGORY_TEMPLATES,
  DOMAIN_KEYS,
  DOMAINS,
  domainTerms,
  FITNESS_SUBJECT_GROUPS,
  GENDER_LABELS,
  hasActiveFilters,
  hasGenderFilter,
  keepFilter,
  levelsOf,
  pickSummary,
  POPULAR_SUBJECTS,
  pruneBagrutUnits,
  parseMaxPrice,
  formatModeParam,
  selectedModes,
  subjectsOf,
  teachingModeLabel,
  teachingModesSummary,
  TEACHING_MODES,
  toggleBagrutUnit,
  toggleFilter,
  toggleTeachingMode,
  TUTOR_GENDERS,
  weekdayOf,
  WEEKDAYS,
  type Domain,
  type Locality,
  type TutorFilters,
} from '@/lib/domain';
import { formatDayLabel, formatShortDay } from '@/lib/format';
import { hasStorableAlertPayload } from '@/lib/tutorAlerts';

import { BottomSheet } from './LazySheet';
import { Button, buttonStyles } from './Button';
import { Chip } from './Chip';
import { LocalityFilter } from './LocalityFilter';
import { PressableScale } from './PressableScale';
import { Segmented, SegmentedMulti } from './Segmented';
import { colors, fonts, radius, space, type } from './theme';
import { useEnter } from './useEnter';

export type BrowseQuery = TutorFilters & { day?: string };

export const DAYS_AHEAD = 7;

const DOMAIN_ICONS: Record<Domain, IconName> = {
  academic: 'school-outline',
  music: 'musical-notes-outline',
  fitness: 'barbell-outline',
};

const DOMAIN_ICON_SIZE = 22;

// The category glyph in one fixed circle, so every tile's icon has the same box
// whatever the glyph's own shape (the barbell is wide and short, the notes tall).
export function DomainIcon({ domain, selected }: { domain: Domain; selected: boolean }) {
  return (
    <View testID="domain-icon" style={[styles.domainIconCircle, selected && styles.domainIconCircleSelected]}>
      <Icon name={DOMAIN_ICONS[domain]} size={DOMAIN_ICON_SIZE} color={selected ? colors.primary : colors.muted} />
    </View>
  );
}

function modeOptions(domain: Domain | undefined) {
  return [
    { value: 'all' as const, label: 'הכול' },
    ...TEACHING_MODES.map((m) => ({ value: m, label: teachingModeLabel(m, domain) })),
  ];
}
const PRICE_OPTIONS = [
  { value: 'all' as const, label: 'ללא הגבלה' },
  { value: 'custom' as const, label: 'עד סכום' },
];

const GENDER_TITLE = 'מגדר בעל המקצוע';
const ANY_GENDER = 'לא משנה';
const GENDER_OPTIONS = [
  { value: 'all' as const, label: ANY_GENDER },
  ...TUTOR_GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] })),
];

// The pill's place when no locality is chosen.
export const ANYWHERE = 'כל הארץ';
export const ANY_TIME = 'מתי שנוח';
export const WEEK_LABEL = 'פנוי השבוע';

// "היום", "מחר", then "יום שלישי 14/1".
export function dayLabel(day: string, today: string | null): string {
  if (day === today) return 'היום';
  if (today && day === addDays(today, 1)) return 'מחר';
  return formatDayLabel(day);
}

export const modeFilterLabel = (mode: BrowseQuery['mode'], domain: Domain | undefined) =>
  teachingModesSummary(mode, domain);

export const priceLabel = (maxPrice: number | undefined) =>
  maxPrice === undefined ? 'ללא הגבלה' : `עד ₪${maxPrice}`;

// Subjects and levels outside the new domain are dropped, the rest stay ("הכול" is no domain).
// The gender filter stays only in a domain that offers it.
export function withDomain(q: BrowseQuery, domain: Domain | undefined): BrowseQuery {
  const subjects = domain ? keepFilter(q.subjects, subjectsOf(domain)) : q.subjects;
  const levels = domain ? keepFilter(q.levels, levelsOf(domain)) : q.levels;
  return {
    ...q,
    domain,
    subjects,
    levels,
    units: pruneBagrutUnits(q.units, subjects ?? [], levels ?? []),
    gender: hasGenderFilter(domain) ? q.gender : undefined,
  };
}

// Clearing the filters keeps the remembered locality.
export const clearedQuery = (q: BrowseQuery): BrowseQuery => (q.locality === undefined ? {} : { locality: q.locality });

type SectionId = 'domain' | 'subject' | 'level' | 'mode' | 'gender' | 'day' | 'price';

// "ללא הגבלה" or a typed maximum. The typed text is local, so a half-typed or empty
// field keeps the custom choice open while the query holds the last valid number.
function PriceFilter({
  label,
  maxPrice,
  onChange,
}: {
  label: string;
  maxPrice: number | undefined;
  onChange: (v: number | undefined) => void;
}) {
  const [custom, setCustom] = useState(maxPrice !== undefined);
  const [text, setText] = useState(maxPrice === undefined ? '' : String(maxPrice));
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.priceBox}>
      <Segmented
        label={label}
        options={PRICE_OPTIONS}
        value={custom ? 'custom' : 'all'}
        onChange={(v) => {
          setCustom(v === 'custom');
          if (v === 'all') {
            setText('');
            onChange(undefined);
          }
        }}
      />
      {custom ? (
        <View style={[styles.priceInputRow, focused && styles.priceInputFocused]}>
          <Text style={styles.priceCurrency}>₪</Text>
          <TextInput
            autoFocus={maxPrice === undefined}
            value={text}
            onChangeText={(t) => {
              const digits = t.replace(/\D/g, '').slice(0, 4);
              setText(digits);
              onChange(parseMaxPrice(digits));
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={4}
            placeholder="למשל 150"
            placeholderTextColor={colors.muted}
            accessibilityLabel="מחיר מרבי בשקלים"
            style={styles.priceInput}
          />
        </View>
      ) : null}
    </View>
  );
}

function Chevron({ open }: { open: boolean }) {
  return <View style={[styles.chevron, { transform: [{ rotate: open ? '-135deg' : '45deg' }] }]} />;
}

// Expanded body of the open section; fades and rises in.
function SectionBody({ children }: { children: ReactNode }) {
  const entering = useEnter();
  return <Animated.View style={[styles.sectionBody, entering]}>{children}</Animated.View>;
}

function Section({
  title,
  value,
  active,
  open,
  onToggle,
  children,
}: {
  title: string;
  value: string;
  active: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <View style={[styles.section, open && styles.sectionOpen]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}: ${value}`}
        onPress={onToggle}
        style={({ pressed }) => [styles.sectionHeader, pressed && styles.sectionHeaderPressed]}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <View style={styles.sectionValueWrap}>
          {open ? null : (
            <Text style={[styles.sectionValue, active && styles.sectionValueActive]} numberOfLines={2}>
              {value}
            </Text>
          )}
          <Chevron open={open} />
        </View>
      </Pressable>
      {open ? <SectionBody>{children}</SectionBody> : null}
    </View>
  );
}

// Each chip toggles on its own; several can be picked.
function BagrutUnitPicker({
  subjects,
  units,
  onToggle,
}: {
  subjects: readonly string[];
  units: readonly string[] | undefined;
  onToggle: (token: string) => void;
}) {
  const rows = bagrutSubjectsWithUnitChoice(subjects);
  if (rows.length === 0) return null;
  return (
    <View style={styles.bagrutBlock}>
      <Text style={styles.bagrutHeading}>יחידות לימוד</Text>
      {rows.map((subject) => (
        <View key={subject} style={styles.bagrutRow}>
          <Text style={styles.bagrutSubject}>{subject}</Text>
          <View style={styles.wrap}>
            {bagrutUnitOptions(subject).map((n) => {
              const token = bagrutUnitToken(subject, n);
              return (
                <Chip key={token} label={String(n)} selected={!!units?.includes(token)} onPress={() => onToggle(token)} />
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

function ChipWrap({
  options,
  picks,
  onToggle,
}: {
  options: readonly string[];
  picks: readonly string[] | undefined;
  onToggle: (v: string) => void;
}) {
  return (
    <View style={styles.wrap}>
      {options.map((o) => (
        <Chip key={o} label={o} selected={!!picks?.includes(o)} onPress={() => onToggle(o)} />
      ))}
    </View>
  );
}

// Fitness subjects sit under their group headers. Other domains stay a flat list.
function SubjectGroups({
  domain,
  options,
  picks,
  onToggle,
}: {
  domain: Domain | undefined;
  options: readonly string[];
  picks: readonly string[] | undefined;
  onToggle: (v: string) => void;
}) {
  if (domain !== 'fitness') return <ChipWrap options={options} picks={picks} onToggle={onToggle} />;
  const allowed = new Set(options);
  return (
    <View style={styles.groups}>
      {FITNESS_SUBJECT_GROUPS.map((group) => {
        const groupOptions = group.subjects.filter((s) => allowed.has(s));
        if (groupOptions.length === 0) return null;
        return (
          <View key={group.label} style={styles.groups}>
            <Text style={styles.groupLabel}>{group.label}</Text>
            <ChipWrap options={groupOptions} picks={picks} onToggle={onToggle} />
          </View>
        );
      })}
    </View>
  );
}

// Two big tiles for the domains, then a quieter "הכול" row.
function DomainChoice({ value, onChange }: { value: Domain | undefined; onChange: (v: Domain | undefined) => void }) {
  const allSelected = value === undefined;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="תחום" style={styles.groups}>
      <View style={styles.domainRow}>
        {DOMAIN_KEYS.map((d) => {
          const t = { value: d, hint: CATEGORY_TEMPLATES[d].hint };
          const selected = value === t.value;
          return (
            <PressableScale
              key={t.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={DOMAINS[t.value]}
              onPress={() => {
                if (selected) return;
                onChange(t.value);
              }}
              style={[styles.domainTile, selected && styles.domainTileSelected]}>
              <DomainIcon domain={t.value} selected={selected} />
              <Text style={[styles.domainLabel, selected && styles.domainLabelSelected]}>{DOMAINS[t.value]}</Text>
              <Text style={styles.domainHint}>{t.hint}</Text>
            </PressableScale>
          );
        })}
      </View>
      <PressableScale
        accessibilityRole="radio"
        accessibilityState={{ checked: allSelected }}
        accessibilityLabel="הכול"
        onPress={() => {
          if (allSelected) return;
          onChange(undefined);
        }}
        style={[styles.domainAll, allSelected && styles.domainTileSelected]}>
        <Text style={[styles.domainAllLabel, allSelected && styles.domainLabelSelected]}>הכול</Text>
      </PressableScale>
    </View>
  );
}

// With a domain, its own subjects. Without one, a few popular ones and a link
// that reveals both full vocabularies.
function SubjectPicker({
  domain,
  picks,
  onToggle,
}: {
  domain: Domain | undefined;
  picks: readonly string[] | undefined;
  onToggle: (v: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  if (domain) return <SubjectGroups domain={domain} options={subjectsOf(domain)} picks={picks} onToggle={onToggle} />;
  if (showAll) {
    return (
      <View style={styles.groups}>
        {DOMAIN_KEYS.map((d) => (
          <View key={d} style={styles.groups}>
            <Text style={styles.groupLabel}>{DOMAINS[d]}</Text>
            <SubjectGroups domain={d} options={subjectsOf(d)} picks={picks} onToggle={onToggle} />
          </View>
        ))}
      </View>
    );
  }
  const popular: readonly string[] = POPULAR_SUBJECTS;
  // Chosen subjects outside the popular few stay visible, first.
  const options = [...(picks ?? []).filter((s) => !popular.includes(s)), ...popular];
  return (
    <View style={styles.groups}>
      <ChipWrap options={options} picks={picks} onToggle={onToggle} />
      <Pressable
        accessibilityRole="button"
        onPress={() => setShowAll(true)}
        style={({ pressed }) => [styles.more, pressed && styles.sectionHeaderPressed]}>
        <Text style={styles.moreLabel}>הצגת הכול ({DOMAIN_KEYS.reduce((n, d) => n + subjectsOf(d).length, 0)})</Text>
      </Pressable>
    </View>
  );
}

// With no domain chosen, every vocabulary shows under its domain name; a value
// shared by two domains (מתחילים) shows once, under the first.
function DomainGrouped({
  domain,
  of,
  picks,
  onToggle,
}: {
  domain: Domain | undefined;
  of: (d: Domain) => readonly string[];
  picks: readonly string[] | undefined;
  onToggle: (v: string) => void;
}) {
  if (domain) return <ChipWrap options={of(domain)} picks={picks} onToggle={onToggle} />;
  const seen = new Set<string>();
  return (
    <View style={styles.groups}>
      {DOMAIN_KEYS.map((d) => {
        const options = of(d).filter((v) => !seen.has(v));
        for (const v of options) seen.add(v);
        return (
          <View key={d} style={styles.groups}>
            <Text style={styles.groupLabel}>{DOMAINS[d]}</Text>
            <ChipWrap options={options} picks={picks} onToggle={onToggle} />
          </View>
        );
      })}
    </View>
  );
}

const SUBJECT_TITLE: Record<Domain, string> = { academic: 'מקצוע', music: 'כלי נגינה', fitness: 'תחום אימון' };
const LEVEL_TITLE: Record<Domain, string> = { academic: 'שלב', music: 'רמה', fitness: 'למי' };

function DayStrip({
  today,
  value,
  week,
  onChange,
  onWeek,
}: {
  today: string;
  value: string | undefined;
  week: boolean;
  onChange: (v: string | undefined) => void;
  onWeek: () => void;
}) {
  const days = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i));
  const tile = (key: string, top: string, bottom: string, selected: boolean, onPress: () => void, label: string) => (
    <PressableScale
      key={key}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.day, selected && styles.daySelected]}>
      <Text style={[styles.dayTop, selected && styles.daySelectedText]}>{top}</Text>
      <Text style={[styles.dayBottom, selected && styles.daySelectedText]}>{bottom}</Text>
    </PressableScale>
  );
  // One radiogroup around the scroller: any day, this week, or one day.
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="מתי">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {tile('any', 'כל', 'יום', value === undefined && !week, () => onChange(undefined), ANY_TIME)}
        {tile('week', 'פנוי', 'השבוע', week, onWeek, WEEK_LABEL)}
        {days.map((d, i) =>
          tile(
            d,
            i === 0 ? 'היום' : i === 1 ? 'מחר' : WEEKDAYS[weekdayOf(d)],
            formatShortDay(d),
            value === d,
            () => onChange(value === d ? undefined : d),
            formatDayLabel(d),
          ),
        )}
      </ScrollView>
    </View>
  );
}

type Props = {
  open: boolean;
  onClose: () => void;
  query: BrowseQuery;
  onChange: Dispatch<SetStateAction<BrowseQuery>>;
  today: string | null;
  // Live result count for the current query; null while it is being counted.
  count: number | null;
  // False when this sheet is not waiting on a result list (the profile alert
  // sheet). Omitted means a null count is still loading, as on search.
  countLoading?: boolean;
  failed: boolean;
  // The chosen locality's row once the locality list has loaded.
  locality: Locality | null;
  onPickLocality: (locality: Locality) => void;
  onClearLocality: () => void;
  onClearAll: () => void;
  onSaveAlert?: () => void;
  alertBusy?: boolean;
};

function resultsLabel(count: number | null, failed: boolean): string {
  if (failed || count === null) return 'הצגת תוצאות';
  if (count === 0) return 'אין בעלי מקצוע מתאימים';
  return count === 1 ? 'הצגת בעל מקצוע אחד' : `הצגת ${count} בעלי מקצוע`;
}

// Stepped filters: one section open at a time, the others show their value.
export function FilterSheet({
  open,
  onClose,
  query,
  onChange,
  today,
  count,
  countLoading,
  failed,
  locality,
  onPickLocality,
  onClearLocality,
  onClearAll,
  onSaveAlert,
  alertBusy,
}: Props) {
  // Each opening starts at the first useful step: the domain until one is chosen.
  const firstSection = (): SectionId => (query.domain ? 'subject' : 'domain');
  const [section, setSection] = useState<SectionId | null>(firstSection);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSection(firstSection());
  }
  const toggle = (id: SectionId) => () => setSection((s) => (s === id ? null : id));
  const set =
    <K extends keyof BrowseQuery>(key: K) =>
    (v: BrowseQuery[K]) =>
      onChange((prev) => (Object.is(prev[key], v) ? prev : { ...prev, [key]: v }));
  const pick = (key: 'subjects' | 'levels') => (v: string) =>
    onChange((prev) => {
      const next = { ...prev, [key]: toggleFilter(prev[key], v) };
      return {
        ...next,
        units: pruneBagrutUnits(prev.units, next.subjects ?? [], next.levels ?? []),
      };
    });
  const pickUnit = (token: string) =>
    onChange((prev) => ({ ...prev, units: toggleBagrutUnit(prev.units, token) }));
  const { domain } = query;
  const counting = countLoading ?? (count === null && !failed);
  const anyFilter = hasActiveFilters(query);
  const storableAlert = hasStorableAlertPayload(query);
  const modeTitle = domain === 'fitness' ? 'איפה מתאמנים' : 'אופן הלימוד';
  const priceTitle = `מחיר ל${domainTerms(domain).session}`;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="סינון"
      footer={
        <View style={styles.footerCol}>
          {storableAlert && onSaveAlert ? (
            <PressableScale
              accessibilityRole="button"
              onPress={onSaveAlert}
              disabled={alertBusy}
              style={[styles.alertCta, alertBusy && styles.alertCtaBusy]}>
              {alertBusy ? <ActivityIndicator size="small" color={colors.primary} /> : null}
              <Text style={styles.alertCtaLabel}>התראה על בעלי מקצוע חדשים</Text>
            </PressableScale>
          ) : null}
          <View style={styles.footer}>
            <Button title="ניקוי" variant="ghost" onPress={onClearAll} disabled={!anyFilter} />
            <PressableScale
              accessibilityRole="button"
              onPress={onClose}
              style={[buttonStyles.base, buttonStyles.primary, styles.show]}>
              {counting ? <ActivityIndicator size="small" color={colors.onPrimary} /> : null}
              <AnimatedCount
                count={failed ? null : count}
                text={resultsLabel(count, failed)}
                holdOnNull={!failed}
                tick={false}
                style={styles.showLabel}
              />
            </PressableScale>
          </View>
        </View>
      }>
      <View style={styles.locality}>
        <LocalityFilter
          selectedId={query.locality}
          locality={locality}
          onPick={onPickLocality}
          onClear={onClearLocality}
        />
      </View>
      <View style={styles.sections}>
        <Section
          title="תחום"
          value={domain ? DOMAINS[domain] : 'הכול'}
          active={!!domain}
          open={section === 'domain'}
          onToggle={toggle('domain')}>
          <DomainChoice
            value={domain}
            onChange={(v) => {
              onChange((prev) => {
                if (prev.domain === v) return prev;
                return withDomain(prev, v);
              });
              if (domain !== v) setSection('subject');
            }}
          />
        </Section>
        <Section
          title={domain ? SUBJECT_TITLE[domain] : 'מקצוע או תחום'}
          value={query.subjects ? pickSummary(query.subjects) : 'הכול'}
          active={!!query.subjects}
          open={section === 'subject'}
          onToggle={toggle('subject')}>
          <SubjectPicker domain={domain} picks={query.subjects} onToggle={pick('subjects')} />
        </Section>
        <Section
          title={domain ? LEVEL_TITLE[domain] : 'שלב או רמה'}
          value={query.levels ? pickSummary(query.levels) : 'הכול'}
          active={!!query.levels}
          open={section === 'level'}
          onToggle={toggle('level')}>
          <DomainGrouped domain={domain} of={levelsOf} picks={query.levels} onToggle={pick('levels')} />
          {query.levels?.includes('בגרויות') ? (
            <BagrutUnitPicker subjects={query.subjects ?? []} units={query.units} onToggle={pickUnit} />
          ) : null}
        </Section>
        <Section
          title={modeTitle}
          value={modeFilterLabel(query.mode, domain)}
          active={!!selectedModes(query.mode)}
          open={section === 'mode'}
          onToggle={toggle('mode')}>
          <SegmentedMulti
            label={modeTitle}
            options={modeOptions(domain)}
            selected={selectedModes(query.mode) ?? ['all']}
            onToggle={(v) =>
              onChange((prev) => {
                const next = toggleTeachingMode(prev.mode, v);
                return formatModeParam(prev.mode) === formatModeParam(next) ? prev : { ...prev, mode: next };
              })
            }
          />
        </Section>
        {hasGenderFilter(domain) ? (
          <Section
            title={GENDER_TITLE}
            value={query.gender ? GENDER_LABELS[query.gender] : ANY_GENDER}
            active={!!query.gender}
            open={section === 'gender'}
            onToggle={toggle('gender')}>
            <Segmented
              label={GENDER_TITLE}
              options={GENDER_OPTIONS}
              value={query.gender ?? 'all'}
              onChange={(v) => set('gender')(v === 'all' ? undefined : v)}
            />
          </Section>
        ) : null}
        {today ? (
          <Section
            title="מתי"
            value={query.day ? dayLabel(query.day, today) : query.week ? WEEK_LABEL : ANY_TIME}
            active={!!query.day || !!query.week}
            open={section === 'day'}
            onToggle={toggle('day')}>
            <DayStrip
              today={today}
              value={query.day}
              week={!!query.week}
              onChange={(day) => onChange((prev) => (prev.day === day && !prev.week ? prev : { ...prev, day, week: undefined }))}
              onWeek={() => onChange((prev) => ({ ...prev, day: undefined, week: prev.week ? undefined : true }))}
            />
          </Section>
        ) : null}
        <Section
          title={priceTitle}
          value={priceLabel(query.maxPrice)}
          active={query.maxPrice !== undefined}
          open={section === 'price'}
          onToggle={toggle('price')}>
          <PriceFilter
            label={priceTitle}
            maxPrice={query.maxPrice}
            onChange={set('maxPrice')}
          />
        </Section>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  priceBox: { gap: space.sm },
  priceInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    backgroundColor: colors.surface,
  },
  priceInputFocused: { borderColor: colors.primary, backgroundColor: colors.background },
  priceCurrency: { ...type.body, color: colors.muted },
  priceInput: { ...type.body, flex: 1, color: colors.text, textAlign: 'right', outlineWidth: 0 },
  locality: { paddingBottom: space.sm },
  sections: { gap: 0 },
  section: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sectionOpen: { paddingBottom: space.lg },
  sectionHeader: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    borderRadius: radius.sm,
  },
  sectionHeaderPressed: { opacity: 0.6 },
  sectionTitle: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  sectionValueWrap: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexShrink: 1 },
  sectionValue: { ...type.small, color: colors.muted, flexShrink: 1 },
  sectionValueActive: { color: colors.primary, fontWeight: fonts.medium },
  chevron: {
    width: 8,
    height: 8,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderColor: colors.muted,
    marginTop: -3,
  },
  sectionBody: { gap: space.md },
  bagrutBlock: { gap: space.md, marginTop: space.sm },
  bagrutHeading: { ...type.small, fontWeight: fonts.medium, color: colors.text },
  bagrutRow: { gap: space.xs },
  bagrutSubject: { ...type.small, color: colors.muted },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  groups: { gap: space.sm },
  more: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', borderRadius: radius.sm },
  moreLabel: { ...type.small, fontWeight: fonts.medium, color: colors.primary, textDecorationLine: 'underline' },
  domainRow: { flexDirection: 'row', gap: space.sm },
  domainTile: {
    flex: 1,
    minHeight: 112,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'flex-start',
    // Top-aligned: a one-line hint must not push its icon and caption below the others.
    justifyContent: 'flex-start',
    gap: 2,
  },
  domainTileSelected: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  domainIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  domainIconCircleSelected: { backgroundColor: colors.primaryTint },
  domainLabel: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  domainLabelSelected: { color: colors.primary },
  domainHint: { ...type.caption, color: colors.muted, alignSelf: 'stretch' },
  domainAll: {
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  domainAllLabel: { ...type.small, fontWeight: fonts.medium, color: colors.text },
  groupLabel: { ...type.caption, fontWeight: fonts.medium, color: colors.muted },
  strip: { gap: space.sm },
  day: {
    width: 56,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  daySelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayTop: { ...type.caption, fontSize: 13, color: colors.muted },
  dayBottom: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  daySelectedText: { color: colors.onPrimary },
  footerCol: { gap: space.sm },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  alertCta: {
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    backgroundColor: colors.background,
  },
  alertCtaBusy: { opacity: 0.7 },
  alertCtaLabel: { ...type.body, fontWeight: fonts.medium, color: colors.primary },
  show: { flex: 1, flexDirection: 'row', gap: space.sm },
  showLabel: { ...type.body, fontWeight: fonts.bold, color: colors.onPrimary },
});
