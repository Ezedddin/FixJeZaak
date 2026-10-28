import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { colors, spacing, typography } from '@/constants/theme';
import { useAuthStore } from '@/store/authStore';

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const signInWithGoogle = useAuthStore((state) => state.signInWithGoogle);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGoogle() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const result = await signInWithGoogle();
    setSubmitting(false);
    if (result.ok) {
      router.replace('/(tabs)');
    } else if (result.message) {
      setError(result.message);
    }
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl }]}>
      <View style={styles.content}>
        <Text style={styles.title}>Welkom bij FixJeZaak</Text>
        <Text style={styles.subtitle}>
          Log in met je Google-account. Heb je nog geen account bij FixJeZaak, dan maken we er meteen een voor je aan.
        </Text>
      </View>

      <View style={styles.footer}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Doorgaan met Google" onPress={handleGoogle} loading={submitting} />
        <Text style={styles.hint}>
          We gebruiken alleen je naam en e-mailadres. Je zaken worden gekoppeld aan je account, zodat niemand anders ze kan inzien.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.xl,
  },
  content: {
    flex: 1,
  },
  title: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  footer: {
    gap: spacing.sm,
  },
  error: {
    ...typography.small,
    color: colors.danger,
    textAlign: 'center',
  },
  hint: {
    ...typography.small,
    color: colors.textTertiary,
    textAlign: 'center',
  },
});
