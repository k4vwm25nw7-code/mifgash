import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  blockBookingCounterparty,
  blockReviewAuthor,
  blockUser,
  submitReport,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  mapBlockError,
  mapReportError,
  REPORT_REASONS,
  REPORT_SENT_MESSAGE,
  reportTargetLabel,
  validateReportDetails,
  type ReportReason,
  type ReportTargetType,
} from '@/lib/moderation';

import { BottomSheet } from './LazySheet';
import { Button } from './Button';
import { Chip, ChoiceRow } from './Chip';
import { Field } from './Field';
import { space, ui } from './theme';

type ReportTarget = { targetType: ReportTargetType; targetId: string };

type BlockTarget =
  | { kind: 'user'; userId: string; label: string }
  | { kind: 'review'; reviewId: string }
  | { kind: 'booking'; bookingId: string };

// Report and block controls for a profile, a review, or a booking note.
export function ContentActions({
  report,
  block,
  returnTo,
  onBlocked,
  leading,
  equal,
}: {
  report?: ReportTarget | null;
  block?: BlockTarget | null;
  returnTo: string;
  onBlocked?: () => void;
  // A button that shares the row with report and block, all three the same size.
  leading?: ReactNode;
  // Report and block split the row into two equal halves.
  equal?: boolean;
}) {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>(REPORT_REASONS[0].id);
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  if (!report && !block && !leading) return null;

  const signedIn = !!session;
  const equalSize = leading !== undefined || equal === true;

  function requireSignIn(): boolean {
    if (signedIn) return true;
    router.push({ pathname: '/login', params: { next: returnTo } });
    return false;
  }

  async function sendReport() {
    if (!report || !requireSignIn()) return;
    const invalid = validateReportDetails(details);
    setError(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      await submitReport({ ...report, reason, details });
      setSent(true);
    } catch (e) {
      setError(mapReportError(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(false);
    }
  }

  async function blockNow() {
    if (!block || !requireSignIn() || blocked) return;
    setBlockError(null);
    setBusy(true);
    try {
      if (block.kind === 'user') await blockUser(block.userId, block.label);
      else if (block.kind === 'review') await blockReviewAuthor(block.reviewId);
      else await blockBookingCounterparty(block.bookingId);
      setBlocked(true);
      onBlocked?.();
    } catch (e) {
      setBlockError(mapBlockError(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={[styles.row, equalSize ? styles.equalRow : null]}>
        {leading}
        {report ? (
          <Button title="דיווח" variant="secondary" grow={equalSize} onPress={() => (requireSignIn() ? setOpen(true) : undefined)} />
        ) : null}
        {block ? (
          <Button
            title={blocked ? 'נחסם' : 'חסימה'}
            variant="secondary"
            grow={equalSize}
            onPress={() => void blockNow()}
            disabled={blocked}
            busy={busy && !open}
          />
        ) : null}
      </View>
      {blockError ? (
        <Text role="alert" style={ui.error}>
          {blockError}
        </Text>
      ) : null}
      {blocked ? <Text style={ui.muted}>המשתמש נחסם. אפשר לבטל את החסימה בפרופיל.</Text> : null}
      {report ? (
        <BottomSheet open={open} onClose={() => setOpen(false)} title={`דיווח על ${reportTargetLabel(report.targetType)}`}>
          {sent ? (
            <View style={styles.form}>
              <Text role="status" style={ui.text}>
                {REPORT_SENT_MESSAGE}
              </Text>
              <Button title="סגירה" variant="secondary" onPress={() => setOpen(false)} />
            </View>
          ) : (
            <View style={styles.form}>
              <Text style={ui.muted}>בחירת סיבה. הפירוט לא חובה.</Text>
              <ChoiceRow label="סיבת הדיווח">
                {REPORT_REASONS.map((item) => (
                  <Chip
                    kind="radio"
                    key={item.id}
                    label={item.label}
                    selected={reason === item.id}
                    onPress={() => setReason(item.id)}
                  />
                ))}
              </ChoiceRow>
              <Field
                label="פירוט"
                hint="לא חובה"
                value={details}
                onChangeText={setDetails}
                multiline
                maxLength={1000}
                error={error ?? undefined}
              />
              <Button title="שליחת הדיווח" onPress={() => void sendReport()} busy={busy} block />
            </View>
          )}
        </BottomSheet>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs, alignItems: 'stretch' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  equalRow: { flexWrap: 'nowrap' },
  form: { gap: space.md },
});
