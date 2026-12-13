import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Field } from '@/components/Field';
import { ScreenShell } from '@/components/ScreenShell';
import { Banner, Section } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { EmptyState, ErrorState, LoadingState } from '@/components/States';
import { colors, fonts, space, type, ui } from '@/components/theme';
import {
  addStudent,
  createInvite,
  renameStudent,
  setMyName,
  type Family,
  type FamilyMember,
  type StudentProfile,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useFamily } from '@/lib/family';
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

function memberLabel(member: FamilyMember, profiles: StudentProfile[]): string {
  if (member.role === 'parent') return 'הורה';
  const profile = profiles.find((p) => p.id === member.student_profile_id);
  return profile ? `תלמיד/ה: ${profile.name}` : 'תלמיד/ה';
}

function FamilyDetails({ family, me, onChanged }: { family: Family; me: FamilyMember; onChanged: () => Promise<void> }) {
  const isParent = me.role === 'parent';
  return (
    <Screen>
      <MyName me={me} onChanged={onChanged} />
      <Section title={isParent ? 'התלמידים במשפחה' : 'התלמיד/ה'}>
        {family.profiles.map((p) =>
          isParent ? (
            <ProfileRow key={p.id} profile={p} onChanged={onChanged} />
          ) : (
            <Text key={p.id} style={ui.text}>
              {p.name}
            </Text>
          ),
        )}
        {isParent ? <AddStudent familyId={me.family_id} onChanged={onChanged} /> : null}
      </Section>
      <Section title="בני המשפחה">
        {family.members.map((m) => (
          <View key={m.user_id} style={styles.member}>
            <Text style={styles.memberName} numberOfLines={1}>
              {m.name || 'ללא שם'}
              {m.user_id === me.user_id ? ' (את/ה)' : ''}
            </Text>
            <Text style={ui.muted}>{memberLabel(m, family.profiles)}</Text>
          </View>
        ))}
      </Section>
      <Invites family={family} me={me} />
    </Screen>
  );
}

function MyName({ me, onChanged }: { me: FamilyMember; onChanged: () => Promise<void> }) {
  const [name, setName] = useState(me.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setMyName(me.user_id, name);
      await onChanged();
    } catch {
      setError('השמירה נכשלה. נסו שוב.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title="השם שלי" hint="כך יראו אותך בני המשפחה והמורים של השיעורים שקבעת.">
      <Field label="שם" value={name} onChangeText={setName} maxLength={NAME_MAX} error={error ?? undefined} />
      <Button title="שמירת השם" variant="secondary" onPress={save} busy={busy} disabled={name.trim() === me.name} />
    </Section>
  );
}

function ProfileRow({ profile, onChanged }: { profile: StudentProfile; onChanged: () => Promise<void> }) {
  const [name, setName] = useState(profile.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = name.trim() !== profile.name;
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
        <Field label="שם התלמיד/ה" value={name} onChangeText={setName} maxLength={NAME_MAX} error={error ?? undefined} />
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
        label="הוספת תלמיד/ה"
        value={name}
        onChangeText={setName}
        maxLength={NAME_MAX}
        placeholder="שם הילד/ה"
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
      setCreated({ url, result: await shareLink('הזמנה למשפחה במפגש', url) });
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
      setError('יש להזין את שם הילד/ה');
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
      {solo ? parentInvite('my-parent', 'הזמנת ההורה שלי (אני התלמיד/ה)', {
        inviterIsChild: true,
        studentProfileId: family.profiles[0].id,
      }) : null}
      {isParent ? (
        <Button
          title={choosingChild ? 'סגירה' : 'הזמנת ילד/ה'}
          variant="secondary"
          onPress={() => setChoosingChild((open) => !open)}
          disabled={busy !== null}
          block
        />
      ) : null}
      {choosingChild ? (
        <View style={styles.picker}>
          <Text style={styles.pickerLabel}>הקישור בשביל</Text>
          <View style={ui.row}>
            {family.profiles.map((p) => (
              <Chip key={p.id} label={p.name} selected={childFor === p.id} onPress={() => setChildFor(p.id)} />
            ))}
            <Chip label="תלמיד/ה חדש/ה" selected={childFor === NEW_STUDENT} onPress={() => setChildFor(NEW_STUDENT)} />
          </View>
          {childFor === NEW_STUDENT ? (
            <Field label="שם הילד/ה" value={newName} onChangeText={setNewName} maxLength={NAME_MAX} />
          ) : null}
          <Button title="יצירת קישור לילד/ה" onPress={inviteChild} busy={busy === 'child'} block />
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
            title="העתקת הקישור"
            variant="ghost"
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
  add: { gap: space.sm, alignItems: 'flex-start' },
  member: { gap: 2, paddingVertical: space.xs },
  memberName: { ...type.body, fontWeight: fonts.medium, color: colors.text },
  picker: { gap: space.sm },
  pickerLabel: { ...type.label, color: colors.text },
  created: { gap: space.sm, alignItems: 'flex-start' },
  url: { ...type.small, color: colors.text, textAlign: 'left', alignSelf: 'stretch' },
});
