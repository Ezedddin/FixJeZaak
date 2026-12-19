import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { PermissionCard } from '@/components/permissions';
import { Card, ScreenHeader } from '@/components/ui';
import { colors, spacing, typography } from '@/constants/theme';
import { usePermissions } from '@/hooks/usePermissions';
import { ALL_PERMISSIONS } from '@/services/permissionsService';
import { useSettingsStore } from '@/store/settingsStore';

export default function PermissionsScreen() {
  const { states, ask } = usePermissions();
  const deadlineReminders = useSettingsStore((state) => state.deadlineReminders);
  const setDeadlineReminders = useSettingsStore((state) => state.setDeadlineReminders);
  const notificationsGranted = states?.notifications === 'granted';

  return (
    <View style={styles.container}>
      <ScreenHeader title="Machtigingen" subtitle="Bepaal waar FixJeZaak toegang toe heeft." />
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
  footnote: {
    ...typography.small,
    color: colors.textTertiary,
    marginTop: spacing.xs,
  },
});
