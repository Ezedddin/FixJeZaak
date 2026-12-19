import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import {
  getAllPermissionStates,
  openAppSettings,
  requestPermission,
  type PermissionKind,
  type PermissionState,
} from '@/services/permissionsService';

/**
 * Current device permission states, refreshed whenever the app comes back to
 * the foreground (e.g. after the user changed them in the device settings).
 */
export function usePermissions() {
  const [states, setStates] = useState<Record<PermissionKind, PermissionState> | null>(null);

  const refresh = useCallback(async () => {
    setStates(await getAllPermissionStates());
  }, []);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  /** Shows the system dialog, or opens the settings when that is no longer possible. */
  const ask = useCallback(
    async (kind: PermissionKind) => {
      const current = states?.[kind];
      if (current === 'blocked') {
        await openAppSettings();
        return;
      }
      const next = await requestPermission(kind);
      setStates((prev) => (prev ? { ...prev, [kind]: next } : prev));
    },
    [states],
  );

  return { states, refresh, ask };
}
