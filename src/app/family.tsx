import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip, ChoiceRow } from '@/components/Chip';
import { Field } from '@/components/Field';
import { ScreenShell } from '@/components/ScreenShell';
import { Banner, Section } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { colors, fonts, space, type, ui } from '@/components/theme';
import {
  addStudent,
  createInvite,
  leaveFamily,
  removeFamilyMember,
  renameStudent,
  setMyName,
  type Family,
  type FamilyMember,
  type StudentProfile,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ACTION } from '@/lib/copy';
import { finalConfirm } from '@/lib/confirm';
import {
  ANONYMOUS_STUDENT_LABEL,
  canLeaveFamily,
  canRemoveMember,
  isPlaceholderName,
  isSoloSelfFamily,
  studentDisplayName,
} from '@/lib/domain';
import { useFamily } from '@/lib/family';
import { memberDisplay } from '@/lib/familyLabels';
import { publicBase, usePublicOrigin } from '@/lib/publicUrl';
import { copyText, shareLink, type ShareResult } from '@/lib/share';

const NAME_MAX = 60;

function Screen({ children }: { children: ReactNode }) {
  return (
    <ScreenShell title="המשפחה" subtitle="תלמידים, הורים והזמנות">
      {children}
    </ScreenShell>
  );
}

export default function FamilyScreen() {
  const { session, loading } = useAuth();
  const family = useFamily();
  if (loading || (session && family.loading)) {
    return (
      <Screen>
        <LoadingState label="טוענים את המשפחה" />
      </Screen>
    );
  }
  if (!session) {
    return (
      <Screen>
        <SignInPrompt message="כדי לנהל את המשפחה יש להתחבר." next="/family" />
      </Screen>
    );
  }
  if (family.failed) {
    return (
      <Screen>
        <ErrorState message="לא הצלחנו לטעון את פרטי המשפחה" onRetry={() => void family.refresh()} />
      </Screen>
    );
  }
  if (!family.family?.me) {
    return (
      <Screen>
        <EmptyState title="החשבון הזה לא שייך למשפחה." />
      </Screen>
    );
  }
  // Keyed by user so drafts never carry over to another account.
  return (
    <FamilyDetails
      key={session.user.id}
      family={family.family}
      me={family.family.me}
      onChanged={family.refresh}
    />
  );
}

function FamilyDetails({ family, me, onChanged }: { family: Family; me: FamilyMember; onChanged: () => Promise<void> }) {
  const { role, roleLoading } = useAuth();
  const [more, setMore] = useState(false);
  const isParent = me.role === 'parent';
  if (roleLoading) {
    return (
      <Screen>
        <LoadingState label="טוענים את החשבון" />
      </Screen>
    );
  }
  if (role === 'tutor' && family.members.length <= 1) {
    return (
      <ScreenShell title="חשבון אישי" subtitle="השם שרואים בשיעורים">
        <MyName me={me} profile={null} onChanged={onChanged} />
      </ScreenShell>
    );
  }
  if (isSoloSelfFamily(family) && !more) {
    return (
      <ScreenShell
        title="השיעור בשבילי"
        subtitle="אפשר לקבוע לעצמך. הוספת ילד או הורה היא רשות.">
        <MyName me={me} profile={family.profiles[0] ?? null} onChanged={onChanged} />
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="הוספת בני משפחה"
          onPress={() => setMore(true)}
          style={styles.familyLink}>
          <Text style={ui.link}>הוספת בני משפחה</Text>
        </Pressable>
      </ScreenShell>
    );
  }
  return (
    <Screen>
      <MyName me={me} profile={null} onChanged={onChanged} />
      <Section title={isParent ? 'התלמידים במשפחה' : 'פרופיל התלמיד'}>
        {family.profiles.map((p) =>
          isParent ? (
            <ProfileRow key={p.id} profile={p} onChanged={onChanged} />
          ) : (
            <Text key={p.id} style={ui.text}>
              {studentDisplayName(p.name)}
            </Text>
          ),
        )}
        {isParent ? <AddStudent familyId={me.family_id} onChanged={onChanged} /> : null}
      </Section>
      <Members family={family} me={me} onChanged={onChanged} />
      <Invites family={family} me={me} />
      <LeaveFamily family={family} onChanged={onChanged} />
    </Screen>
  );
}

const MOVE_EXPLAINED =
  'ההתחברות עוברת למשפחה חדשה משלה ולא תהיה לה עוד גישה למשפחה הזאת. החשבון של הילד לוקח איתו את הפרופיל, השיעורים והמועדפים.';

function Members({ family, me, onChanged }: { family: Family; me: FamilyMember; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function remove(member: FamilyMember, title: string) {
    if (!(await finalConfirm(`להסיר את ${title} מהמשפחה?`, MOVE_EXPLAINED))) return;
    setBusy(member.user_id);
    setError(null);
    try {
      await removeFamilyMember(member.user_id);
      await onChanged();
    } catch {
      setError('ההסרה נכשלה. נסו שוב.');
    } finally {
      setBusy(null);
    }
  }
  return (
    <Section title="בני המשפחה">
      {family.members.map((m) => {
        const { title, subtitle } = memberDisplay(m, family.profiles);
        return (
          <View key={m.user_id} style={styles.memberRow}>
            <View style={styles.member}>
              <Text style={styles.memberName} numberOfLines={1}>
                {title}
                {m.user_id === me.user_id ? ' (אני)' : ''}
              </Text>
              {subtitle ? <Text style={ui.muted}>{subtitle}</Text> : null}
            </View>
            {canRemoveMember(me, m, family.members) ? (
              <Button
                title="הסרה"
                variant="ghost"
                onPress={() => void remove(m, title)}
                busy={busy === m.user_id}
                disabled={busy !== null && busy !== m.user_id}
              />
            ) : null}
          </View>
        );
      })}
      {error ? <Banner tone="danger" message={error} /> : null}
    </Section>
  );
}

function LeaveFamily({ family, onChanged }: { family: Family; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!canLeaveFamily(family.members)) {
    return <Text style={ui.muted}>זה החשבון היחיד במשפחה, ולכן אי אפשר לצאת ממנה. מחיקת החשבון נמצאת בפרופיל.</Text>;
  }
  async function leave() {
    if (!(await finalConfirm('לצאת מהמשפחה?', MOVE_EXPLAINED))) return;
    setBusy(true);
    setError(null);
    try {
      await leaveFamily();
      await onChanged();
    } catch {
      setError('היציאה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title="יציאה מהמשפחה" hint={MOVE_EXPLAINED}>
      {error ? <Banner tone="danger" message={error} /> : null}
      <Button title="יציאה מהמשפחה" variant="destructive" onPress={() => void leave()} busy={busy} block />
    </Section>
  );
}

function MyName({
  me,
  profile,
  onChanged,
}: {
  me: FamilyMember;
  // When set, this is the only student profile and the same person. One name updates both.
  profile: StudentProfile | null;
  onChanged: () => Promise<void>;
}) {
  const saved = !isPlaceholderName(me.name)
    ? me.name
    : profile && !isPlaceholderName(profile.name)
      ? profile.name
      : me.name;
  const [name, setName] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unchanged = name.trim() === saved.trim();
  async function save() {
    if (!name.trim()) {
      setError('יש להזין שם');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const trimmed = name.trim();
      await setMyName(me.user_id, trimmed);
      if (profile && profile.name.trim() !== trimmed) await renameStudent(profile.id, trimmed);
      await onChanged();
    } catch {
      setError('השמירה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title="השם שלי" hint="כך יופיע השם בשיעורים ובפנייה לבעל המקצוע.">
      <Field label="שם" value={name} onChangeText={setName} maxLength={NAME_MAX} error={error ?? undefined} />
      <Button title="שמירת השם" onPress={() => void save()} busy={busy} disabled={unchanged} />
    </Section>
  );
}

function ProfileRow({ profile, onChanged }: { profile: StudentProfile; onChanged: () => Promise<void> }) {
  // An unnamed profile starts empty (placeholder "שם"), not with the 'ללא שם' label.
  const shown = studentDisplayName(profile.name);
  const initial = shown === ANONYMOUS_STUDENT_LABEL ? '' : shown.trim();
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = name.trim() !== initial;
  async function save() {
    if (!name.trim()) {
      setError('יש להזין שם');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await renameStudent(profile.id, name);
      await onChanged();
    } catch {
      setError('השמירה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Field
          label="שם התלמיד"
          value={name}
          onChangeText={setName}
          maxLength={NAME_MAX}
          placeholder="שם"
          error={error ?? undefined}
        />
      </View>
      {changed ? <Button title="שמירה" variant="secondary" onPress={save} busy={busy} /> : null}
    </View>
  );
}

function AddStudent({ familyId, onChanged }: { familyId: string; onChanged: () => Promise<void> }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function add() {
    if (!name.trim()) {
      setError('יש להזין שם');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await addStudent(familyId, name);
      setName('');
      await onChanged();
    } catch {
      setError('ההוספה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.add}>
      <Field
        label="הוספת תלמיד"
        value={name}
        onChangeText={setName}
        maxLength={NAME_MAX}
        placeholder="שם התלמיד"
        error={error ?? undefined}
      />
      <Button title="הוספה" variant="secondary" onPress={add} busy={busy} />
    </View>
  );
}

type Created = { url: string; result: ShareResult };

const SHARE_RESULT: Record<Exclude<ShareResult, null>, { tone: 'success' | 'danger'; message: string }> = {
  shared: { tone: 'success', message: 'הקישור שותף' },
  copied: { tone: 'success', message: 'הקישור הועתק' },
  failed: { tone: 'danger', message: 'לא הצלחנו להעתיק. אפשר להעתיק את הקישור ידנית.' },
};

// New student profile in the child invite picker.
const NEW_STUDENT = 'new';

function Invites({ family, me }: { family: Family; me: FamilyMember }) {
  const origin = usePublicOrigin();
  const isParent = me.role === 'parent';
  // A parent alone with one profile may be a student inviting their own parent.
  const solo = isParent && family.members.length === 1 && family.profiles.length === 1;
  const [choosingChild, setChoosingChild] = useState(false);
  const [childFor, setChildFor] = useState<string>(family.profiles[0]?.id ?? NEW_STUDENT);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);

  async function invite(key: string, input: Parameters<typeof createInvite>[0]) {
    if (origin === null) return;
    setBusy(key);
    setError(null);
    setCreated(null);
    try {
      const token = await createInvite(input);
      const url = `${origin}${publicBase()}/join?token=${encodeURIComponent(token)}`;
      setCreated({ url, result: await shareLink('הזמנה למשפחה ב־Leenk', url) });
      setChoosingChild(false);
      setNewName('');
    } catch {
      setError('לא הצלחנו ליצור הזמנה. נסו שוב.');
    } finally {
      setBusy(null);
    }
  }

  function inviteChild() {
    if (childFor === NEW_STUDENT && !newName.trim()) {
      setError('יש להזין שם');
      return;
    }
    void invite(
      'child',
      childFor === NEW_STUDENT ? { kind: 'child', newStudentName: newName } : { kind: 'child', studentProfileId: childFor },
    );
  }

  const parentInvite = (key: string, title: string, extra: { inviterIsChild?: boolean; studentProfileId?: string }) => (
    <Button
      title={title}
      variant="secondary"
      onPress={() => invite(key, { kind: 'parent', ...extra })}
      busy={busy === key}
      disabled={busy !== null && busy !== key}
      block
    />
  );

  return (
    <Section title="הזמנה למשפחה" hint="שולחים קישור. הקישור בתוקף 7 ימים ולשימוש אחד.">
      {parentInvite('parent', 'הזמנת הורה', {})}
      {solo ? parentInvite('my-parent', 'הזמנת ההורים שלי', {
        inviterIsChild: true,
        studentProfileId: family.profiles[0].id,
      }) : null}
      {isParent ? (
        <Button
          title={choosingChild ? 'סגירה' : 'הזמנת ילד'}
          variant="secondary"
          onPress={() => setChoosingChild((open) => !open)}
          disabled={busy !== null}
          block
        />
      ) : null}
      {choosingChild ? (
        <View style={styles.picker}>
          <Text style={styles.pickerLabel}>הקישור בשביל</Text>
          <ChoiceRow label="הקישור בשביל">
            {family.profiles.map((p) => (
              <Chip
                kind="radio"
                key={p.id}
                label={studentDisplayName(p.name)}
                selected={childFor === p.id}
                onPress={() => setChildFor(p.id)}
              />
            ))}
            <Chip
              kind="radio"
              label="תלמיד חדש"
              selected={childFor === NEW_STUDENT}
              onPress={() => setChildFor(NEW_STUDENT)}
            />
          </ChoiceRow>
          {childFor === NEW_STUDENT ? (
            <Field label="שם הילד" value={newName} onChangeText={setNewName} maxLength={NAME_MAX} />
          ) : null}
          <Button title="יצירת קישור לילד" onPress={inviteChild} busy={busy === 'child'} block />
        </View>
      ) : null}
      {error ? <Banner tone="danger" message={error} /> : null}
      {created ? (
        <View style={styles.created}>
          {created.result ? (
            <Banner tone={SHARE_RESULT[created.result].tone} message={SHARE_RESULT[created.result].message} />
          ) : null}
          <Text selectable style={styles.url} accessibilityLabel="קישור ההזמנה">
            {created.url}
          </Text>
          <Button
            title={ACTION.copyLink}
            variant="secondary"
            onPress={async () => {
              const ok = await copyText(created.url);
              setCreated({ ...created, result: ok ? 'copied' : 'failed' });
            }}
          />
        </View>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  add: { gap: space.sm },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  member: { flex: 1, gap: 2, paddingVertical: space.xs },
  memberName: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  picker: { gap: space.sm },
  pickerLabel: { ...type.label, color: colors.text },
  created: { gap: space.sm, alignItems: 'flex-start' },
  url: { ...type.small, color: colors.text, textAlign: 'left', alignSelf: 'stretch' },
  familyLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
});
