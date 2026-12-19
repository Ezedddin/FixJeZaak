import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PermissionCard } from '@/components/permissions';
import { Button } from '@/components/ui';
import { colors, spacing, typography } from '@/constants/theme';
import { usePermissions } from '@/hooks/usePermissions';
import { ALL_PERMISSIONS } from '@/services/permissionsService';
import { useSettingsStore } from '@/store/settingsStore';

/** Shown once after onboarding: explains and asks for the device permissions. */
export default function OnboardingPermissionsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { states, ask } = usePermissions();
  const setHasSeenPermissionsIntro = useSettingsStore((state) => state.setHasSeenPermissionsIntro);

  const allHandled =
    states !== null && ALL_PERMISSIONS.every((kind) => states[kind] !== 'undetermined');

  function finish() {
    setHasSeenPermissionsIntro(true);
    router.replace('/(tabs)');
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.xl }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Nog één ding</Text>
        <Text style={styles.subtitle}>
          Om je zaak goed te regelen vragen we om een paar toestemmingen. Je kunt dit altijd later
          wijzigen via Profiel → Machtigingen.
        </Text>
        <View style={styles.cards}>
          {ALL_PERMISSIONS.map((kind) => (
            <PermissionCard key={kind} kind={kind} state={states?.[kind]} onPress={() => void ask(kind)} />
          ))}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button label={allHandled ? 'Doorgaan' : 'Ga verder'} onPress={finish} fullWidth />
        {!allHandled ? (
          <Pressable onPress={finish} hitSlop={8}>
            <Text style={styles.skipText}>Later instellen</Text>
          </Pressable>
        ) : null}
      </View>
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
    paddingBottom: spacing.xl,
  },
  title: {
    ...typography.display,
    fontSize: 27,
    lineHeight: 33,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  subtitle: {
    ...typography.bodyLg,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
  },
  cards: {
    gap: spacing.sm,
  },
  footer: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    gap: spacing.lg,
    alignItems: 'center',
  },
  skipText: {
    ...typography.smallMedium,
    color: colors.textTertiary,
  },
});
