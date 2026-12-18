import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { ContactLine } from '@/components/LegalPage';
import { menuBack, ScreenShell } from '@/components/ScreenShell';
import { Banner, Section } from '@/components/Section';
import { SignInPrompt } from '@/components/SignInPrompt';
import { LoadingState } from '@/components/States';
import { space, type, ui } from '@/components/theme';
import { countUpcomingLessons, deleteMyAccount } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { finalConfirm } from '@/lib/confirm';
import { useAccount } from '@/lib/account';
import { deleteAccountConfirmOk } from '@/lib/domain';

type Situation = 'tutor' | 'student' | 'linked';

// 'linked': an older account whose login shares its data with another login;
// deleting it removes only this login.
function situation(role: string | null, memberCount: number): Situation {
  if (role === 'tutor') return 'tutor';
  return memberCount > 1 ? 'linked' : 'student';
}

function bullets(s: Situation): { deleted: string[]; kept: string[] } {
  switch (s) {
    case 'tutor':
      return {
        deleted: [
          'הפרופיל המקצועי, התמונה, סוגי השיעורים, היומן והקישור לתשלום.',
          'החשבון וההתחברות (הטלפון).',
          'שיעורים עתידיים במצב ממתין או מאושר יבוטלו; התלמידים יראו אותם כ«בוטל».',
        ],
        kept: ['שיעורים שהתקיימו נשארים ברשומות התלמידים, בלי שמכם.'],
      };
    case 'student':
      return {
        deleted: [
          'החשבון וההתחברות (הטלפון).',
          'הפרופיל, המועדפים וההתראות.',
          'שיעורים עתידיים במצב ממתין או מאושר יבוטלו ויופיעו ביומן בעל המקצוע כ«בוטל».',
        ],
        kept: ['רשומות שיעורים לעבר ביומן בעל המקצוע, בלי שם (מופיעות כ«ללא שם»).'],
      };
    case 'linked':
      return {
        deleted: ['ההתחברות שלכם בלבד (הטלפון).', 'השם שלכם יוסר מהשיעורים שקבעתם.'],
        kept: [
          'החשבון מקושר להתחברות נוספת: השיעורים והמועדפים נשארים לה.',
          'מחיקת החשבון לא מבטלת שיעורים עתידיים.',
        ],
      };
  }
}

// Shown to signed-out visitors: the public account-deletion page the stores link to.
const SIGNED_OUT = {
  steps: [
    'מתחברים לאפליקציה או לאתר עם הטלפון של החשבון.',
    'בפרופיל בוחרים «מחיקת חשבון», מקלידים «מחק» ומאשרים. המחיקה מיידית.',
  ],
  deleted: [
    'החשבון וההתחברות.',
    'פרופיל מקצועי, אם יש: התמונה, סוגי השיעורים, היומן ופרטי התשלום.',
    'המועדפים וההתראות.',
    'שיעורים עתידיים מתבטלים והצד השני מקבל הודעה.',
  ],
  kept: [
    'שיעורים שכבר התקיימו נשארים אצל הצד השני, בלי פרטים מזהים.',
    'ביקורות שנכתבו נשארות בלי שם.',
  ],
};

function BulletList({ items }: { items: string[] }) {
  return (
    <View style={styles.list}>
      {items.map((line) => (
        <Text key={line} style={styles.item}>
          {'\u2022 '}
          {line}
        </Text>
      ))}
    </View>
  );
}

export default function DeleteAccountScreen() {
  const { session, loading, role, roleLoading, signOut } = useAuth();
  const account = useAccount();
  const [confirmText, setConfirmText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const memberCount = account.account?.members.length ?? 0;
  const kind = situation(role, memberCount);
  const copy = useMemo(() => bullets(kind), [kind]);
  // Deleting the account's last login cancels the upcoming lessons of every
  // profile it can see, so all of them are counted.
  const counted = kind === 'student' ? account.account?.profiles ?? [] : [];
  const idsKey = counted.map((p) => p.id).join(',');
  // Tagged with the profile ids it counts, so a stale count never shows.
  const [upcoming, setUpcoming] = useState<{ key: string; count: number } | null>(null);
  useEffect(() => {
    if (!idsKey) return;
    let live = true;
    countUpcomingLessons(idsKey.split(',')).then(
      (count) => {
        if (live) setUpcoming({ key: idsKey, count });
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [idsKey]);

  if (loading || roleLoading || (session && account.loading)) {
    return (
      <ScreenShell title="מחיקת חשבון" subtitle="לא ניתן לשחזר" back={menuBack(role)}>
        <LoadingState label="טוענים" sections={2} />
      </ScreenShell>
    );
  }

  if (!session) {
    return (
      <ScreenShell title="מחיקת חשבון" subtitle="לא ניתן לשחזר" back={menuBack(role)}>
        <SignInPrompt message="כדי למחוק חשבון יש להתחבר תחילה." next="/delete-account" />
        <Section title="איך מוחקים חשבון">
          <BulletList items={SIGNED_OUT.steps} />
        </Section>
        <Section title="מה נמחק">
          <BulletList items={SIGNED_OUT.deleted} />
        </Section>
        <Section title="מה נשמר">
          <BulletList items={SIGNED_OUT.kept} />
        </Section>
        <ContactLine lead="אין גישה לחשבון? אפשר לבקש מחיקה" />
      </ScreenShell>
    );
  }

  const typedOk = deleteAccountConfirmOk(confirmText);

  async function onDelete() {
    if (!session || !typedOk) return;
    const ok = await finalConfirm(
      'למחוק את החשבון?',
      'הפעולה סופית. לא ניתן לשחזר את החשבון או את הנתונים שנמחקים.',
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await deleteMyAccount(session.user.id, role === 'tutor');
      await signOut();
      router.replace('/?deleted=1');
    } catch {
      setError('מחיקת החשבון נכשלה. נסו שוב או פנו אלינו.');
      setBusy(false);
    }
  }

  return (
    <ScreenShell title="מחיקת חשבון" subtitle="לא ניתן לשחזר" back={menuBack(role)}>
      <Section title="מה יימחק">
        <BulletList items={copy.deleted} />
        {idsKey && upcoming?.key === idsKey && upcoming.count > 0 ? (
          <Text style={styles.item}>{upcoming.count === 1 ? 'שיעור עתידי אחד יבוטל' : `${upcoming.count} שיעורים עתידיים יבוטלו`}</Text>
        ) : null}
      </Section>
      <Section title="מה יישאר">
        <BulletList items={copy.kept} />
      </Section>
      <Section hint="הקלידו את המילה «מחק» ואז אשרו את המחיקה.">
        <Field
          label="אישור"
          value={confirmText}
          onChangeText={setConfirmText}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
        />
        {error ? <Banner tone="danger" message={error} /> : null}
        <Button
          title="מחיקת החשבון לצמיתות"
          variant="destructive"
          block
          disabled={!typedOk}
          busy={busy}
          onPress={() => void onDelete()}
        />
        <Text style={ui.muted}>אין תקופת חסד ואין אפשרות ביטול אחרי האישור.</Text>
      </Section>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  item: { ...type.body, textAlign: 'right', writingDirection: 'rtl' },
});
