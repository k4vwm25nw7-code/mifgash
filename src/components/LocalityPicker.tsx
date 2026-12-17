import { Icon } from '@/components/Icon';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet } from './LazySheet';
import { PressableScale } from './PressableScale';
import { colors, fonts, radius, space, type } from './theme';
import { bidiPlaceName, districtLabel, searchLocalities, type Locality } from '@/lib/domain';

const RESULTS = 30;

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  localities: readonly Locality[];
  onSelect: (locality: Locality) => void;
  selectedId?: number | null;
  // A short note shown instead of the action, e.g. "כבר ברשימה"; such rows are disabled.
  unavailable?: (locality: Locality) => string | null;
};

// Bottom sheet with Hebrew autocomplete over the CBS locality list.
export function LocalityPicker({ open, onClose, title, localities, onSelect, selectedId, unavailable }: Props) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchLocalities(query, localities, RESULTS), [query, localities]);

  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={close}
      title={title}
      // Fixed height: only the result list shrinks while typing, the sheet does not drop.
      tall
      footer={<Text style={styles.credit}>נתוני יישובים: הלשכה המרכזית לסטטיסטיקה, data.gov.il</Text>}>
      <View style={styles.search}>
        <Icon name="search" size={20} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="חיפוש יישוב, למשל רמת גן"
          placeholderTextColor={colors.muted}
          accessibilityLabel="חיפוש יישוב"
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          style={styles.input}
        />
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ניקוי החיפוש"
            onPress={() => setQuery('')}
            hitSlop={8}
            style={styles.clear}>
            <Icon name="close-circle" size={20} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.caption}>{query.trim() ? 'תוצאות' : 'יישובים גדולים'}</Text>
      {results.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="location-outline" size={28} color={colors.muted} />
          <Text style={styles.emptyTitle}>לא מצאנו יישוב בשם הזה</Text>
          <Text style={styles.caption}>נסו לכתוב חלק אחר מהשם או בלי מקף.</Text>
        </View>
      ) : (
        <View style={styles.list} accessibilityRole="list">
          {results.map((l, i) => {
            const note = unavailable?.(l) ?? null;
            const selected = l.id === selectedId;
            return (
              <View key={l.id}>
                {i > 0 ? <View style={styles.hairline} /> : null}
                <PressableScale
                  accessibilityRole="button"
                  accessibilityLabel={l.name_he}
                  accessibilityHint={note ?? undefined}
                  accessibilityState={{ disabled: !!note, selected }}
                  disabled={!!note}
                  onPress={() => {
                    onSelect(l);
                    close();
                  }}
                  style={styles.row}>
                  <View style={[styles.pin, selected && styles.pinSelected]}>
                    <Icon
                      name={selected ? 'location' : 'location-outline'}
                      size={18}
                      color={selected ? colors.onPrimary : colors.primary}
                    />
                  </View>
                  <View style={styles.rowText}>
                    <Text style={[styles.name, note ? styles.nameMuted : null]} numberOfLines={1}>
                      {bidiPlaceName(l.name_he)}
                    </Text>
                    {l.district ? <Text style={styles.caption}>{districtLabel(l.district)}</Text> : null}
                  </View>
                  {note ? <Text style={styles.caption}>{note}</Text> : null}
                  {selected ? <Icon name="checkmark" size={20} color={colors.primary} /> : null}
                </PressableScale>
              </View>
            );
          })}
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    ...type.body,
    flex: 1,
    minHeight: 46,
    color: colors.text,
    textAlign: 'right',
    outlineWidth: 0,
  },
  clear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  caption: { ...type.caption, color: colors.muted },
  list: {
    marginTop: -space.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  hairline: { height: 1, backgroundColor: colors.border, marginHorizontal: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.md },
  pin: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinSelected: { backgroundColor: colors.primary },
  rowText: { flex: 1, gap: 1 },
  name: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  nameMuted: { color: colors.muted },
  empty: { alignItems: 'center', gap: space.xs, paddingVertical: space.xl },
  emptyTitle: { ...type.label, color: colors.text },
  credit: { ...type.caption, color: colors.muted, textAlign: 'center' },
});
