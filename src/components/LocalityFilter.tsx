import { Icon } from '@/components/Icon';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { LocalityPicker } from './LocalityPicker';
import { PressableScale } from './PressableScale';
import { colors, fonts, radius, space, type } from './theme';
import { fetchLocalities } from '@/lib/api';
import { bidiPlaceName, type Locality } from '@/lib/domain';

type Props = {
  // The chosen locality's id, and its row once the list has loaded.
  selectedId: number | undefined;
  locality: Locality | null;
  onPick: (locality: Locality) => void;
  onClear: () => void;
};

// "היישוב שלי: רמת גן" with a pin and a clear button; tapping opens the
// locality autocomplete. Without a choice, search covers the whole country.
export function LocalityFilter({ selectedId, locality, onPick, onClear }: Props) {
  const [localities, setLocalities] = useState<Locality[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'open' | 'failed'>('idle');
  const chosen = selectedId !== undefined;

  const open = () => {
    setState('loading');
    fetchLocalities().then(
      (all) => {
        setLocalities(all);
        setState('open');
      },
      () => setState('failed'),
    );
  };

  const name = locality?.name_he ?? null;
  const label = chosen ? `היישוב שלי: ${name ?? ''}`.trim() : 'בחירת יישוב';

  return (
    <View style={styles.wrap}>
      <View style={[styles.row, chosen && styles.rowChosen]}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={chosen ? `${label}. החלפה` : label}
          accessibilityHint={chosen ? undefined : 'בעלי מקצוע שמגיעים אליך ובעלי מקצוע אונליין'}
          onPress={open}
          disabled={state === 'loading'}
          style={styles.main}>
          <View style={[styles.pin, chosen && styles.pinChosen]}>
            <Icon
              name={chosen ? 'location' : 'location-outline'}
              size={18}
              color={chosen ? colors.onPrimary : colors.primary}
            />
          </View>
          <View style={styles.text}>
            {chosen ? (
              <Text style={styles.title} numberOfLines={1}>
                היישוב שלי: <Text style={styles.name}>{name ? bidiPlaceName(name) : '…'}</Text>
              </Text>
            ) : (
              <>
                <Text style={[styles.title, styles.name]}>בחירת יישוב</Text>
                <Text style={styles.hint} numberOfLines={1}>
                  בעלי מקצוע שמגיעים אליך, וגם אונליין
                </Text>
              </>
            )}
          </View>
          {state === 'loading' ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : chosen ? null : (
            <Icon name="chevron-back" size={18} color={colors.muted} />
          )}
        </PressableScale>
        {chosen ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ניקוי היישוב"
            onPress={onClear}
            hitSlop={8}
            style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
            <Icon name="close-circle" size={22} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {state === 'failed' ? (
        <Text style={styles.error} role="alert">
          לא הצלחנו לטעון את רשימת היישובים. נסו שוב.
        </Text>
      ) : null}
      {localities ? (
        <LocalityPicker
          open={state === 'open'}
          onClose={() => setState('idle')}
          title="היישוב שלי"
          localities={localities}
          selectedId={selectedId}
          onSelect={onPick}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  rowChosen: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  main: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingStart: space.md,
    paddingEnd: space.md,
  },
  pin: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinChosen: { backgroundColor: colors.primary },
  text: { flex: 1, alignItems: 'flex-start', gap: 1 },
  title: { ...type.body, color: colors.text, alignSelf: 'stretch' },
  name: { fontWeight: fonts.bold },
  hint: { ...type.caption, color: colors.muted, alignSelf: 'stretch' },
  clear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginEnd: space.xs },
  pressed: { opacity: 0.6 },
  error: { ...type.caption, color: colors.danger },
});
