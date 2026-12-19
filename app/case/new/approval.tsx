import { useRouter } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { Button, ConfirmationModal, ScreenHeader } from '@/components/ui';
import { colors, spacing, typography } from '@/constants/theme';
import { caseService } from '@/services/caseService';
import { mandateService } from '@/services/mandateService';
import { selectCaseById, useCasesStore } from '@/store/casesStore';
import { useIntakeStore } from '@/store/intakeStore';
import type { GeneratedLegalDocument } from '@/types';

function letterText(doc: GeneratedLegalDocument): string {
  const header = [`Aan: ${doc.recipient}`, `Betreft: ${doc.subject}`];
  if (doc.reference) header.push(`Kenmerk: ${doc.reference}`);
  return [header.join('\n'), ...doc.paragraphs].join('\n\n');
}

export default function FinalApprovalScreen() {
  const router = useRouter();
  const caseId = useIntakeStore((state) => state.caseId);
  const generatedDocument = useIntakeStore((state) => state.generatedDocument);
  const resetIntake = useIntakeStore((state) => state.reset);
  const approveGeneratedDocument = useCasesStore((state) => state.approveGeneratedDocument);
  const markFilingRequested = useCasesStore((state) => state.markFilingRequested);
  const backendCaseId = useCasesStore(
    (state) => selectCaseById(state.cases, caseId ?? undefined)?.backendCaseId,
  );
  const hasMandate = useCasesStore(
    (state) => Boolean(selectCaseById(state.cases, caseId ?? undefined)?.mandate),
  );

  /** null = modal closed; otherwise how the approved letter will be sent. */
  const [confirmMode, setConfirmMode] = useState<'self' | 'fixjezaak' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!generatedDocument || !caseId) return null;

  async function handleConfirmApprove() {
    const doc = generatedDocument!;
    const mode = confirmMode;
    setSubmitting(true);
    setError(null);
    const result = await caseService.approveDocument({
      backendCaseId,
      backendActionId: doc.backendActionId,
      paragraphs: doc.paragraphs,
    });
    if (!result.ok) {
      setSubmitting(false);
      setConfirmMode(null);
      setError(result.message);
      return;
    }
    approveGeneratedDocument(caseId!);

    if (mode === 'fixjezaak') {
      if (!hasMandate) {
        // Signing the machtiging files the letter right after.
        setSubmitting(false);
        setConfirmMode(null);
        resetIntake();
        router.replace({ pathname: '/case/[id]/mandate', params: { id: caseId!, file: '1' } });
        return;
      }
      const filing = await mandateService.requestFiling(backendCaseId, doc.backendActionId);
      setSubmitting(false);
      setConfirmMode(null);
      resetIntake();
      if (filing.ok) markFilingRequested(caseId!);
      router.replace({ pathname: '/case/[id]', params: { id: caseId! } });
      return;
    }

    setSubmitting(false);
    setConfirmMode(null);

    // FixJeZaak does not send anything itself (yet): hand the approved letter
    // to the user so they can send it to the authority.
    await Share.share({ title: doc.subject, message: letterText(doc) }).catch(() => undefined);

    resetIntake();
    router.replace({ pathname: '/case/[id]', params: { id: caseId! } });
  }

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Klaar om goed te keuren"
        subtitle="Kies of FixJeZaak de brief namens jou indient, of dat je hem zelf verstuurt."
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.row}>
          <Text style={styles.label}>Aan</Text>
          <Text style={styles.value}>{generatedDocument.recipient}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Betreft</Text>
          <Text style={styles.value}>{generatedDocument.subject}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Bijlagen</Text>
          <View style={{ gap: 4 }}>
            {generatedDocument.attachments.map((attachment) => (
              <View key={attachment} style={styles.attachmentRow}>
                <FileText size={15} color={colors.accent} strokeWidth={2} />
                <Text style={styles.value}>{attachment}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Goedkeuren & laat FixJeZaak indienen" onPress={() => setConfirmMode('fixjezaak')} />
        <Button label="Goedkeuren & zelf versturen" variant="secondary" onPress={() => setConfirmMode('self')} />
        <Text style={styles.hint}>
          {hasMandate
            ? 'Je hebt FixJeZaak al gemachtigd voor deze zaak.'
            : 'Laat je FixJeZaak indienen, dan onderteken je eerst een machtiging.'}
        </Text>
      </View>

      <ConfirmationModal
        visible={confirmMode !== null}
        title="Bezwaar goedkeuren"
        description={
          confirmMode === 'fixjezaak'
            ? `Je keurt deze brief aan ${generatedDocument.recipient} goed. Een jurist van FixJeZaak dient hem namens jou in${hasMandate ? '.' : ', nadat je een machtiging hebt ondertekend.'}`
            : `Je keurt deze brief aan ${generatedDocument.recipient} goed. Je kunt hem hierna delen of kopiëren en zelf versturen.`
        }
        confirmLabel="Goedkeuren"
        loading={submitting}
        onConfirm={handleConfirmApprove}
        onCancel={() => setConfirmMode(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  row: {
    gap: 4,
  },
  label: {
    ...typography.small,
    color: colors.textTertiary,
  },
  value: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  attachmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hint: {
    ...typography.small,
    color: colors.textTertiary,
    textAlign: 'center',
  },
  footer: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  error: {
    ...typography.small,
    color: colors.danger,
  },
});
