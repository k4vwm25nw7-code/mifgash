import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  blockBookingCounterparty,
  blockReviewAuthor,
  blockUser,
  submitReport,
  unblockBookingCounterparty,
  unblockReviewAuthor,
  unblockUser,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import {
  BLOCK_BUTTON_LABEL,
  BLOCKED_BUTTON_LABEL,
  BLOCKED_HINT,
  mapBlockError,
  mapReportError,
  REPORT_REASONS,
  REPORT_SENT_MESSAGE,
  reportTargetLabel,
  UNBLOCK_BUTTON_LABEL,
  UNBLOCK_FAILED_MESSAGE,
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
  onUnblocked,
  initiallyBlocked = false,
  leading,
  equal,
}: {
  report?: ReportTarget | null;
  block?: BlockTarget | null;
  returnTo: string;
  onBlocked?: () => void;
  onUnblocked?: () => void;
  // Already known to the screen. No extra lookup when it is omitted.
  initiallyBlocked?: boolean;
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
  // Null until the person presses. A later known value can still fill in.
  const [override, setOverride] = useState<boolean | null>(null);
  const blocked = override ?? initiallyBlocked;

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

  async function unblockNow() {
    if (!block) return;
    if (block.kind === 'user') await unblockUser(block.userId);
    else if (block.kind === 'review') await unblockReviewAuthor(block.reviewId);
    else await unblockBookingCounterparty(block.bookingId);
  }

  async function blockNow() {
    if (!block || !requireSignIn()) return;
    setBlockError(null);
    setBusy(true);
    try {
      if (blocked) {
        await unblockNow();
        setOverride(false);
        onUnblocked?.();
        return;
      }
      if (block.kind === 'user') await blockUser(block.userId, block.label);
      else if (block.kind === 'review') await blockReviewAuthor(block.reviewId);
      else await blockBookingCounterparty(block.bookingId);
      setOverride(true);
      onBlocked?.();
    } catch (e) {
      setBlockError(blocked ? UNBLOCK_FAILED_MESSAGE : mapBlockError(e instanceof Error ? e.message : ''));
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
            title={blocked ? BLOCKED_BUTTON_LABEL : BLOCK_BUTTON_LABEL}
            accessibilityLabel={blocked ? UNBLOCK_BUTTON_LABEL : undefined}
            variant="secondary"
            grow={equalSize}
            onPress={() => void blockNow()}
            busy={busy && !open}
          />
        ) : null}
      </View>
      {blockError ? (
        <Text role="alert" style={ui.error}>
          {blockError}
        </Text>
      ) : null}
      {blocked ? <Text style={ui.muted}>{BLOCKED_HINT}</Text> : null}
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
