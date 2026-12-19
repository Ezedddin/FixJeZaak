import { Bell, Camera, Check } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { permissionInfo, type PermissionKind, type PermissionState } from '@/services/permissionsService';

const ICONS: Record<PermissionKind, LucideIcon> = {
  camera: Camera,
  notifications: Bell,
};

interface PermissionCardProps {
  kind: PermissionKind;
  state: PermissionState | undefined;
  onPress: () => void;
}

function actionLabel(state: PermissionState | undefined): string | null {
  switch (state) {
    case 'undetermined':
    case 'denied':
      return 'Toestaan';
    case 'blocked':
      return 'Open instellingen';
    default:
      return null;
  }
}

function statusLabel(state: PermissionState | undefined): string {
  switch (state) {
    case 'granted':
      return 'Toegestaan';
    case 'blocked':
      return 'Geweigerd — wijzig dit in je instellingen';
    case 'denied':
      return 'Geweigerd';
    case 'unavailable':
      return 'Alleen beschikbaar in de app';
    case 'undetermined':
      return 'Nog niet gevraagd';
    default:
      return '…';
  }
}

export function PermissionCard({ kind, state, onPress }: PermissionCardProps) {
  const info = permissionInfo[kind];
  const Icon = ICONS[kind];
  const label = actionLabel(state);
  const granted = state === 'granted';

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.iconWrap, granted && styles.iconWrapGranted]}>
          <Icon size={18} color={granted ? colors.success : colors.primary} strokeWidth={2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{info.title}</Text>
          <Text style={[styles.status, granted && styles.statusGranted]}>{statusLabel(state)}</Text>
        </View>
        {granted ? <Check size={20} color={colors.success} strokeWidth={2.5} /> : null}
      </View>
      <Text style={styles.description}>{info.description}</Text>
      {label ? (
        <Pressable
          style={styles.action}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${info.title}`}
        >
          <Text style={styles.actionText}>{label}</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapGranted: {
    backgroundColor: colors.successBg,
  },
  title: {
    ...typography.bodyMedium,
    color: colors.textPrimary,
  },
  status: {
    ...typography.small,
    color: colors.textTertiary,
    marginTop: 1,
  },
  statusGranted: {
    color: colors.success,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
  },
  action: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.accentMuted,
  },
  actionText: {
    ...typography.smallMedium,
    color: colors.accent,
  },
});
