import { useRouter } from 'expo-router';
import { ChevronRight, FileSignature } from 'lucide-react-native';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { PermissionCard } from '@/components/permissions';
import { Card, ScreenHeader } from '@/components/ui';
import { colors, spacing, typography } from '@/constants/theme';
import { usePermissions } from '@/hooks/usePermissions';
import { ALL_PERMISSIONS } from '@/services/permissionsService';
import { useCasesStore } from '@/store/casesStore';
import { useSettingsStore } from '@/store/settingsStore';
import { formatDate } from '@/utils/format';

export default function PermissionsScreen() {
  const router = useRouter();
  const { states, ask } = usePermissions();
  const cases = useCasesStore((state) => state.cases);
  const mandatedCases = useMemo(() => cases.filter((c) => c.mandate), [cases]);
  const deadlineReminders = useSettingsStore((state) => state.deadlineReminders);
  const setDeadlineReminders = useSettingsStore((state) => state.setDeadlineReminders);
  const notificationsGranted = states?.notifications === 'granted';

  return (
    <View style={styles.container}>
      <ScreenHeader title="Machtigingen" subtitle="Bepaal waar FixJeZaak toegang toe heeft en wat het namens jou mag doen." />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {ALL_PERMISSIONS.map((kind) => (
          <PermissionCard key={kind} kind={kind} state={states?.[kind]} onPress={() => void ask(kind)} />
        ))}

        {states?.notifications !== 'unavailable' ? (
          <Card style={styles.toggleCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleLabel}>Herinneringen voor deadlines</Text>
              <Text style={styles.toggleHint}>
                {notificationsGranted
                  ? '7, 3 en 1 dag voor een deadline krijg je een melding.'
                  : 'Sta eerst meldingen toe om herinneringen te krijgen.'}
              </Text>
            </View>
            <Switch
              value={deadlineReminders && notificationsGranted}
              disabled={!notificationsGranted}
              onValueChange={setDeadlineReminders}
              trackColor={{ true: colors.primary, false: colors.border }}
            />
          </Card>
        ) : null}

        <Text style={styles.sectionTitle}>Juridische machtigingen</Text>
        <Text style={styles.sectionHint}>
          Zaken waarin FixJeZaak namens jou mag optreden. Je geeft een machtiging per zaak, bij het indienen
          van je bezwaar.
        </Text>
        {mandatedCases.length === 0 ? (
          <Card>
            <Text style={styles.toggleHint}>Je hebt nog geen machtigingen gegeven.</Text>
          </Card>
        ) : (
          mandatedCases.map((c) => (
            <Card
              key={c.id}
              style={styles.mandateRow}
              onPress={() => router.push({ pathname: '/case/[id]/mandate', params: { id: c.id } })}
            >
              <FileSignature size={18} color={colors.success} strokeWidth={2} />
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleLabel}>{c.title}</Text>
                <Text style={styles.toggleHint}>
                  {c.mandate!.authority} · sinds {formatDate(c.mandate!.signedAt)}
                </Text>
              </View>
              <ChevronRight size={18} color={colors.textTertiary} />
            </Card>
          ))
        )}

        <Text style={styles.footnote}>
          Bestanden kies je zelf via de bestandskiezer; daarvoor hoeft FixJeZaak geen toegang tot al je
          foto's of bestanden.
        </Text>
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
    gap: spacing.sm,
  },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  toggleLabel: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  toggleHint: {
    ...typography.small,
    color: colors.textSecondary,
    marginTop: 1,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  sectionHint: {
    ...typography.small,
    color: colors.textSecondary,
  },
  mandateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  footnote: {
    ...typography.small,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
});
