import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { BottomSheet } from '@/components/LazySheet';
import { Banner } from '@/components/Section';
import { space, ui } from '@/components/theme';
import { addTutorStudent, updateTutorStudent } from '@/lib/api';
import {
  formatIsraeliPhone,
  STUDENT_NAME_MAX,
  tutorStudentError,
  type TutorStudent,
  type TutorStudentInput,
} from '@/lib/domain';

type Props = {
  open: boolean;
  onClose: () => void;
  tutorId: string;
  // null adds a new student.
  student: TutorStudent | null;
  onSaved: () => void;
};

const phoneText = (phone: string | null) => (phone ? formatIsraeliPhone(phone) : '');

// Name and optional contact details of a regular student.
export function TutorStudentSheet({ open, onClose, tutorId, student, onSaved }: Props) {
  const [form, setForm] = useState<TutorStudentInput>({
    name: student?.name ?? '',
    phone: phoneText(student?.phone ?? null),
    parent_name: student?.parent_name ?? '',
    parent_phone: phoneText(student?.parent_phone ?? null),
  });
  const [invalid, setInvalid] = useState<{ field: keyof TutorStudentInput; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (field: keyof TutorStudentInput) => (value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    if (invalid?.field === field) setInvalid(null);
  };

  function requestClose() {
    if (busy) return;
    onClose();
  }

  async function save() {
    if (busy) return;
    const checked = tutorStudentError(form);
    if ('error' in checked) {
      setInvalid(checked);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (student) await updateTutorStudent(student.id, checked.fields);
      else await addTutorStudent(tutorId, checked.fields);
      onSaved();
      onClose();
    } catch {
      setError('השמירה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }

  const errorOf = (field: keyof TutorStudentInput) => (invalid?.field === field ? invalid.error : undefined);

  return (
    <BottomSheet open={open} onClose={requestClose} title={student ? 'עריכת פרטים' : 'הוספה לרשימת התלמידים'}>
      <View style={styles.body}>
        <Field
          label="שם"
          value={form.name}
          onChangeText={set('name')}
          maxLength={STUDENT_NAME_MAX}
          autoComplete="off"
          error={errorOf('name')}
        />
        <Field
          label="טלפון (לא חובה)"
          value={form.phone}
          onChangeText={set('phone')}
          inputMode="tel"
          keyboardType="phone-pad"
          placeholder="050-1234567"
          error={errorOf('phone')}
        />
        <Field
          label="שם ההורה (לא חובה)"
          value={form.parent_name}
          onChangeText={set('parent_name')}
          maxLength={STUDENT_NAME_MAX}
          autoComplete="off"
          error={errorOf('parent_name')}
        />
        <Field
          label="טלפון של ההורה (לא חובה)"
          value={form.parent_phone}
          onChangeText={set('parent_phone')}
          inputMode="tel"
          keyboardType="phone-pad"
          placeholder="050-1234567"
          error={errorOf('parent_phone')}
        />
        <Text style={ui.muted}>הפרטים גלויים רק לך ונועדו לעזור לך בניהול האישי. המערכת לא שולחת הודעות לתלמידים ברשימה הזו.</Text>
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
});
