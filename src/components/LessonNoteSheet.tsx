import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { BottomSheet } from '@/components/LazySheet';
import { Banner } from '@/components/Section';
import { colors, space, type, ui } from '@/components/theme';
import { LESSON_NOTE_MAX } from '@/lib/domain';

type Props = {
  open: boolean;
  onClose: () => void;
  // Which lesson: student, day and time.
  lessonLabel: string;
  note: string;
  onSave: (note: string) => Promise<void>;
};

// A short private note on one lesson: what was covered, homework.
export function LessonNoteSheet({ open, onClose, lessonLabel, note, onSave }: Props) {
  const [draft, setDraft] = useState(note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function requestClose() {
    if (busy) return;
    onClose();
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(draft.trim());
      onClose();
    } catch {
      setError('שמירת ההערה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet open={open} onClose={requestClose} title="הערה לשיעור">
      <View style={styles.body}>
        <Text style={styles.lesson}>{lessonLabel}</Text>
        <Field
          label="הערה"
          hint={`רק לך. עד ${LESSON_NOTE_MAX} תווים.`}
          placeholder="מה למדנו, מה לתרגל עד הפעם הבאה"
          value={draft}
          onChangeText={setDraft}
          maxLength={LESSON_NOTE_MAX}
          multiline
        />
        {error ? <Banner tone="danger" message={error} /> : null}
        <View style={ui.row}>
          <Button title="שמירה" onPress={save} busy={busy} disabled={busy} />
          <Button title="חזרה" variant="secondary" onPress={requestClose} disabled={busy} />
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  lesson: { ...type.label, color: colors.muted },
});
