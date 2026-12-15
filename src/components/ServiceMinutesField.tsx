import { StyleSheet, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { Field } from '@/components/Field';
import { GroupLabel } from '@/components/Section';
import { space, ui } from '@/components/theme';
import { digitsOnly, parseServiceMinutes, SERVICE_MINUTE_CHIPS } from '@/lib/domain';

// Quick chips for the common lengths, plus a numeric field for any 10–300 step of 5.
export function ServiceMinutesField({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const minutes = parseServiceMinutes(value);
  return (
    <View style={styles.wrap}>
      <GroupLabel>משך (דקות)</GroupLabel>
      <View style={ui.row}>
        {SERVICE_MINUTE_CHIPS.map((m) => (
          <Chip key={m} label={String(m)} selected={minutes === m} onPress={() => onChange(String(m))} />
        ))}
      </View>
      <Field
        label="משך בדקות"
        value={value}
        onChangeText={(v) => onChange(digitsOnly(v))}
        inputMode="numeric"
        maxLength={3}
        placeholder="60"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
});
