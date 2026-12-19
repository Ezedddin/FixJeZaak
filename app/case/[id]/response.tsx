import { useLocalSearchParams, useRouter } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AnalysisSection } from '@/components/case';
import { Button, EmptyState, ScreenHeader, StatusBadge } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { backendClient } from '@/services/backendClient';
import { selectCaseById, useCasesStore } from '@/store/casesStore';
import type { CaseResponse } from '@/types';
import { toneColors, type StatusTone } from '@/utils/caseStatus';
import { formatDate } from '@/utils/format';

const KIND_LABEL: Record<CaseResponse['kind'], string> = {
  ontvangstbevestiging: 'Ontvangstbevestiging',
  verzoek_om_informatie: 'Verzoek om informatie',
  uitstel: 'Uitstel van beslissing',
  beslissing: 'Beslissing',
};

function presentation(r: CaseResponse): { label: string; title: string; tone: StatusTone } {
  if (r.kind === 'beslissing') {
    if (r.outcome === 'gegrond') return { label: 'Gegrond', title: 'Je bezwaar is gegrond verklaard', tone: 'success' };
    if (r.outcome === 'deels_gegrond') return { label: 'Deels gegrond', title: 'Je bezwaar is deels gegrond verklaard', tone: 'success' };
    return { label: 'Ongegrond', title: 'Je bezwaar is afgewezen', tone: 'danger' };
  }
  if (r.kind === 'verzoek_om_informatie') return { label: KIND_LABEL[r.kind], title: 'Er is meer informatie nodig', tone: 'warning' };
  if (r.kind === 'uitstel') return { label: KIND_LABEL[r.kind], title: 'De beslissing duurt langer', tone: 'info' };
  return { label: KIND_LABEL[r.kind], title: 'Je bezwaar is ontvangen', tone: 'info' };
}

export default function ResponseReceivedScreen() {
  const router = useRouter();
  const { id, responseId } = useLocalSearchParams<{ id: string; responseId?: string }>();
  const legalCase = useCasesStore((state) => selectCaseById(state.cases, id));

  if (!legalCase) return null;

  const responses = legalCase.responses ?? [];
  const current = responses.find((r) => r.id === responseId) ?? responses[responses.length - 1];
  const authority = legalCase.mandate?.authority ?? legalCase.generatedDocument?.recipient ?? legalCase.counterparty;

  if (!current) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Reactie" subtitle={authority} />
        <EmptyState icon={FileText} title="Nog geen reactie" description="Zodra er een reactie op je bezwaar is, zie je die hier." />
      </View>
    );
  }

  const view = presentation(current);
  const palette = toneColors[view.tone];
  const fileUrl = current.file && legalCase.backendCaseId ? backendClient.responseFileUrl(legalCase.backendCaseId, current.id) : null;
  const needsUserAction =
    current.kind === 'verzoek_om_informatie' || (current.kind === 'beslissing' && current.outcome === 'ongegrond');
  const earlier = responses.filter((r) => r.id !== current.id).reverse();

  return (
    <View style={styles.container}>
      <ScreenHeader title="Reactie op je bezwaar" subtitle={authority} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.statusBlock, { backgroundColor: palette.bg, borderColor: palette.border }]}>
          <StatusBadge label={view.label} tone={view.tone} />
          <Text style={styles.statusTitle}>{view.title}</Text>
          <Text style={styles.meta}>
            Brief van {formatDate(current.receivedAt)} · uitgelegd door {current.juristName}
          </Text>
        </View>

        <AnalysisSection title="Wat staat er in de brief?" text={current.summary} />

        {current.amountSaved ? (
          <AnalysisSection
            title="Wat levert het op?"
            text={`Je bespaart ${current.amountSaved.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' })}.`}
          />
        ) : null}

        {current.nextSteps.length > 0 ? <AnalysisSection title="Wat kun je nu doen?" items={current.nextSteps} /> : null}

        {fileUrl ? (
          <Pressable style={styles.fileRow} onPress={() => void Linking.openURL(fileUrl)} accessibilityRole="link">
            <FileText size={18} color={colors.accent} strokeWidth={2} />
            <Text style={styles.fileText}>Bekijk de brief ({current.file!.name})</Text>
          </Pressable>
        ) : null}

        <View style={styles.buttons}>
          {needsUserAction ? (
            <Button label="Plan een gesprek met een jurist" onPress={() => router.push('/help/booking')} />
          ) : null}
          <Button
            label="Stel een vraag aan FixJeZaak"
            variant={needsUserAction ? 'secondary' : 'primary'}
            onPress={() => router.push({ pathname: '/case/[id]/assistant', params: { id: legalCase.id } })}
          />
        </View>

        {earlier.length > 0 ? (
          <View style={styles.earlier}>
            <Text style={styles.sectionTitle}>Eerdere reacties</Text>
            {earlier.map((r) => (
              <Pressable
                key={r.id}
                style={styles.earlierRow}
                onPress={() => router.setParams({ responseId: r.id })}
                accessibilityRole="button"
              >
                <Text style={styles.earlierTitle}>{presentation(r).title}</Text>
                <Text style={styles.meta}>{formatDate(r.receivedAt)}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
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
    gap: spacing.xl,
  },
  statusBlock: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.xs,
    alignItems: 'flex-start',
  },
  statusTitle: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  meta: {
    ...typography.small,
    color: colors.textSecondary,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  fileText: {
    ...typography.bodyMedium,
    color: colors.accent,
    flexShrink: 1,
  },
  buttons: {
    gap: spacing.sm,
  },
  earlier: {
    gap: spacing.xs,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  earlierRow: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    gap: 2,
  },
  earlierTitle: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
});
