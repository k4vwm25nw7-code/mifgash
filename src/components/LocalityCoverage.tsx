import { Icon, type IconName } from '@/components/Icon';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { LocalityPicker } from './LocalityPicker';
import { PressableScale } from './PressableScale';
import { RadiusSlider } from './RadiusSlider';
import { GroupLabel } from './Section';
import { colors, fonts, radius, shadow, space, type } from './theme';
import { fetchLocalities } from '@/lib/api';
import { ACTION } from '@/lib/copy';
import {
  coverageHeadline,
  coveredLocalities,
  DEFAULT_RADIUS_KM,
  distanceKm,
  domainTerms,
  excludeLocality,
  formatKm,
  includeLocality,
  isWithinRadius,
  localityNamesPreview,
  type CoverageEdits,
  type DomainTerms,
  type Locality,
} from '@/lib/domain';

export type Coverage = CoverageEdits & {
  online: boolean;
  in_person: boolean;
  at_home: boolean;
  base_locality_id: number | null;
  radius_km: number | null;
};

type Props = {
  value: Coverage;
  onChange: (patch: Partial<Coverage>) => void;
  // Category wording (אימונים, מתאמנים); lessons and students by default.
  terms?: DomainTerms;
  // Shown under the base locality button (e.g. "missing" on save).
  error?: string | null;
};

const PAGE = 40;
const PREVIEW_DELAY_MS = 250;

// Where the tutor teaches: in person (base locality, travel radius, a live
// preview of the covered localities with manual add/remove, "at my home")
// and online ("גם אונליין" only next to in-person work).
export function LocalityCoverage({ value, onChange, error, terms = domainTerms(undefined) }: Props) {
  return (
    <View style={styles.wrap}>
      <ToggleRow
        icon="people-outline"
        title={`${terms.sessions} פרונטליים`}
        hint={`פגישה פנים אל פנים, אצל ה${terms.client} או אצלך`}
        value={value.in_person}
        onChange={(in_person) => onChange({ in_person })}
      />
      {value.in_person ? <InPerson value={value} onChange={onChange} error={error} terms={terms} /> : null}
      <View style={styles.divider} />
      <ToggleRow
        icon="videocam-outline"
        title={value.in_person ? 'גם אונליין' : 'אונליין'}
        hint={`${terms.sessions} בשיחת וידאו, מכל מקום`}
        value={value.online}
        onChange={(online) => onChange({ online })}
      />
    </View>
  );
}

function InPerson({ value, onChange, error, terms }: Props & { terms: DomainTerms }) {
  const [localities, setLocalities] = useState<Locality[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [picking, setPicking] = useState<'base' | 'extra' | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchLocalities()
      .then((all) => active && setLocalities(all))
      .catch(() => active && setLoadError(true));
    return () => {
      active = false;
    };
  }, [attempt]);
  const retry = () => {
    setLoadError(false);
    setAttempt((a) => a + 1);
  };

  // The preview follows the slider 250 ms after it stops, not on every step.
  const [previewRadius, setPreviewRadius] = useState(value.radius_km);
  useEffect(() => {
    const timer = setTimeout(() => setPreviewRadius(value.radius_km), PREVIEW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value.radius_km]);

  const byId = useMemo(() => new Map((localities ?? []).map((l) => [l.id, l])), [localities]);
  const base = value.base_locality_id != null ? (byId.get(value.base_locality_id) ?? null) : null;

  if (loadError) {
    return (
      <View style={[styles.panel, styles.center]} role="alert">
        <Text style={styles.errorText}>לא הצלחנו לטעון את רשימת היישובים.</Text>
        <TextButton icon="refresh" label={ACTION.retry} onPress={retry} />
      </View>
    );
  }
  if (!localities) {
    return (
      <View style={[styles.panel, styles.center]} accessibilityLabel="טוענים יישובים">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      <View style={styles.group}>
        <GroupLabel>יישוב הבסיס</GroupLabel>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={base ? `יישוב הבסיס: ${base.name_he}. החלפה` : 'בחירת יישוב בסיס'}
          onPress={() => setPicking('base')}
          style={[styles.pickButton, error ? styles.pickButtonInvalid : null]}>
          <View style={styles.pin}>
            <Icon name="location" size={18} color={colors.primary} />
          </View>
          <Text style={[styles.pickText, !base && styles.placeholder]} numberOfLines={1}>
            {base ? base.name_he : 'בחירת יישוב'}
          </Text>
          <Icon name="chevron-back" size={18} color={colors.muted} />
        </PressableScale>
        {error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : (
          <Text style={styles.hint}>היישוב שממנו יוצאים ל{terms.sessions}. לא מוצגת כתובת.</Text>
        )}
      </View>

      {base && value.radius_km != null ? (
        <>
          <RadiusSlider value={value.radius_km} onChange={(radius_km) => onChange({ radius_km })} />
          <Preview
            base={base}
            radiusKm={previewRadius ?? value.radius_km}
            localities={localities}
            value={value}
            onChange={onChange}
            onAdd={() => setPicking('extra')}
          />
        </>
      ) : null}

      <ToggleRow
        icon="home-outline"
        title="אצלי בבית"
        hint={`${terms.clients} יכולים להגיע אליך`}
        value={value.at_home}
        onChange={(at_home) => onChange({ at_home })}
      />

      <LocalityPicker
        open={picking === 'base'}
        onClose={() => setPicking(null)}
        title="יישוב הבסיס"
        localities={localities}
        selectedId={value.base_locality_id}
        onSelect={(l) =>
          onChange({
            base_locality_id: l.id,
            radius_km: value.radius_km ?? DEFAULT_RADIUS_KM,
            // The base itself is always covered.
            excluded_locality_ids: value.excluded_locality_ids.filter((id) => id !== l.id),
          })
        }
      />
      {base && value.radius_km != null ? (
        <LocalityPicker
          open={picking === 'extra'}
          onClose={() => setPicking(null)}
          title="הוספת יישוב"
          localities={localities}
          unavailable={(l) =>
            l.id === base.id ||
            value.extra_locality_ids.includes(l.id) ||
            (isWithinRadius(base, value.radius_km ?? 0, l) && !value.excluded_locality_ids.includes(l.id))
              ? 'כבר ברשימה'
              : null
          }
          onSelect={(l) => onChange(includeLocality(value, l.id, isWithinRadius(base, value.radius_km ?? 0, l)))}
        />
      ) : null}
    </View>
  );
}

function Preview({ base, radiusKm, localities, value, onChange, onAdd }: {
  base: Locality;
  radiusKm: number;
  localities: readonly Locality[];
  value: Coverage;
  onChange: (patch: Partial<Coverage>) => void;
  onAdd: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const covered = useMemo(
    () => coveredLocalities(base, radiusKm, localities, value.extra_locality_ids, value.excluded_locality_ids),
    [base, radiusKm, localities, value.extra_locality_ids, value.excluded_locality_ids],
  );
  const removed = useMemo(
    () =>
      localities.filter((l) => value.excluded_locality_ids.includes(l.id) && isWithinRadius(base, radiusKm, l)),
    [base, radiusKm, localities, value.excluded_locality_ids],
  );
  const others = covered.filter((l) => l.id !== base.id).map((l) => l.name_he);
  const extras = new Set(value.extra_locality_ids);

  return (
    <View style={styles.preview}>
      <View style={styles.previewHead}>
        <View style={styles.previewIcon}>
          <Icon name="map-outline" size={20} color={colors.primary} />
        </View>
        <View style={styles.previewText}>
          <Text style={styles.headline} role="status">
            {coverageHeadline(covered.length)}
          </Text>
          {others.length > 0 ? (
            <Text style={styles.hint} numberOfLines={2}>
              {localityNamesPreview(others)}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.actions}>
        <TextButton
          icon={expanded ? 'chevron-up' : 'chevron-down'}
          label={expanded ? 'הסתרת הרשימה' : 'כל היישובים ועריכה'}
          onPress={() => setExpanded((e) => !e)}
          expanded={expanded}
        />
        <TextButton icon="add-circle-outline" label="הוספת יישוב" onPress={onAdd} />
      </View>

      {expanded ? (
        <View style={styles.list}>
          {covered.slice(0, shown).map((l, i) => {
            const isBase = l.id === base.id;
            const caption = isBase
              ? 'יישוב הבסיס'
              : extras.has(l.id)
                ? `נוסף ידנית · ${formatKm(distanceKm(base.lat, base.lng, l.lat, l.lng))}`
                : formatKm(distanceKm(base.lat, base.lng, l.lat, l.lng));
            return (
              <View key={l.id}>
                {i > 0 ? <View style={styles.hairline} /> : null}
                <View style={styles.listRow}>
                  <View style={styles.rowText}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {l.name_he}
                    </Text>
                    <Text style={styles.caption}>{caption}</Text>
                  </View>
                  {isBase ? null : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`הסרת ${l.name_he}`}
                      onPress={() => onChange(excludeLocality(value, l.id))}
                      hitSlop={6}
                      style={({ pressed }) => [styles.remove, pressed && styles.removePressed]}>
                      <Icon name="close" size={18} color={colors.muted} />
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
          {covered.length > shown ? (
            <View style={styles.more}>
              <TextButton
                icon="ellipsis-horizontal"
                label={`הצגת עוד ${Math.min(PAGE, covered.length - shown)}`}
                onPress={() => setShown((s) => s + PAGE)}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      {removed.length > 0 ? (
        <View style={styles.group}>
          <Text style={styles.caption}>הוסרו מהטווח ({removed.length})</Text>
          <View style={styles.pills}>
            {removed.map((l) => (
              <PressableScale
                key={l.id}
                accessibilityRole="button"
                accessibilityLabel={`החזרת ${l.name_he}`}
                onPress={() => onChange(includeLocality(value, l.id, true))}
                style={styles.pill}>
                <Text style={styles.pillText}>{l.name_he}</Text>
                <Icon name="arrow-undo" size={14} color={colors.primary} />
              </PressableScale>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function ToggleRow({ icon, title, hint, value, onChange }: {
  icon: IconName;
  title: string;
  hint: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ checked: value }}
      aria-checked={value}
      onPress={() => onChange(!value)}
      style={styles.toggle}>
      <View style={[styles.toggleIcon, value && styles.toggleIconOn]}>
        <Icon name={icon} size={20} color={value ? colors.onPrimary : colors.primary} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.toggleTitle}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      {/* Visual only: the whole row is the switch. The knob sits at the end side when on. */}
      <View style={[styles.switchTrack, value && styles.switchTrackOn]}>
        <View style={styles.switchKnob} />
      </View>
    </Pressable>
  );
}

function TextButton({ icon, label, onPress, expanded }: {
  icon: IconName;
  label: string;
  onPress: () => void;
  expanded?: boolean;
}) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      style={styles.textButton}>
      <Icon name={icon} size={18} color={colors.primary} />
      <Text style={styles.textButtonLabel}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  divider: { height: 1, backgroundColor: colors.border },
  panel: {
    gap: space.lg,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  center: { alignItems: 'center', justifyContent: 'center', minHeight: 96, gap: space.sm },
  group: { gap: space.sm },
  hint: { ...type.small, color: colors.muted },
  caption: { ...type.caption, color: colors.muted },
  errorText: { ...type.caption, fontSize: 13, color: colors.danger },
  pickButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  pickButtonInvalid: { borderColor: colors.danger },
  pin: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickText: { ...type.body, fontWeight: fonts.medium, color: colors.text, flex: 1 },
  placeholder: { color: colors.muted, fontWeight: fonts.regular },
  preview: {
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  previewIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm + 2,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewText: { flex: 1, gap: 2 },
  headline: { ...type.body, fontWeight: fonts.bold, color: colors.text },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  textButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
  },
  textButtonLabel: { ...type.label, color: colors.primary },
  list: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.xs },
  hairline: { height: 1, backgroundColor: colors.border },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52 },
  rowText: { flex: 1, gap: 1 },
  rowName: { ...type.body, color: colors.text },
  remove: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  removePressed: { backgroundColor: colors.border },
  more: { alignItems: 'center', paddingTop: space.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  pillText: { ...type.small, color: colors.text, textDecorationLine: 'line-through' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52 },
  toggleIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleIconOn: { backgroundColor: colors.primary },
  toggleTitle: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  switchTrack: {
    width: 46,
    height: 28,
    padding: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  switchTrackOn: { backgroundColor: colors.primary, justifyContent: 'flex-end' },
  switchKnob: { width: 22, height: 22, borderRadius: radius.pill, backgroundColor: colors.background, boxShadow: shadow.raised },
});
