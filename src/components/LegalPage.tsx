import { Link } from 'expo-router';
import { Platform, StyleSheet, Text } from 'react-native';

import { ScreenShell } from './ScreenShell';
import { Section } from './Section';
import { space, ui } from './theme';

export type LegalSection = { title: string; paragraphs: string[] };

export const LEGAL_UPDATED = 'עודכן לאחרונה: 13 בדצמבר 2026';

// How to reach the operator: the in-app contact form.
export function ContactLine({ lead }: { lead: string }) {
  return (
    <Text style={ui.text}>
      {`${lead} דרך `}
      <Link href="/contact" style={ui.link}>
        צור/י קשר
      </Link>
      .
    </Text>
  );
}

// A plain-text legal page: dated sections, then the contact line.
export function LegalPage({ title, sections, contactLead }: {
  title: string;
  sections: LegalSection[];
  contactLead: string;
}) {
  return (
    <ScreenShell title={title} subtitle={LEGAL_UPDATED}>
      {sections.map((section) => (
        <Section key={section.title} title={section.title}>
          {section.paragraphs.map((p) => (
            <Text key={p} style={[ui.text, styles.paragraph]}>
              {p}
            </Text>
          ))}
        </Section>
      ))}
      <Section title="יצירת קשר">
        <ContactLine lead={contactLead} />
      </Section>
    </ScreenShell>
  );
}

// Footer links to both pages and the contact form, on the login screen,
// the profile and in the menu.
export function LegalLinks({ onNavigate }: { onNavigate?: () => void }) {
  // On web the links are inline, so vertical padding grows their tap area to 44px
  // without moving the line; native nested text ignores padding.
  const linkStyle = Platform.OS === 'web' ? [styles.link, styles.linkWeb] : styles.link;
  return (
    <Text style={[ui.muted, styles.links]}>
      <Link href="/privacy" onPress={onNavigate} style={linkStyle}>
        מדיניות פרטיות
      </Link>
      {'  ·  '}
      <Link href="/terms" onPress={onNavigate} style={linkStyle}>
        תנאי שימוש
      </Link>
      {'  ·  '}
      <Link href="/contact" onPress={onNavigate} style={linkStyle}>
        צור/י קשר
      </Link>
    </Text>
  );
}

const styles = StyleSheet.create({
  paragraph: { marginBottom: space.xs },
  links: { textAlign: 'center', paddingVertical: space.sm },
  link: { ...ui.muted, textDecorationLine: 'underline' },
  linkWeb: { paddingVertical: 12 },
});
