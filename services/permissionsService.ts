import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { Alert, Platform } from 'react-native';

/**
 * Device permissions FixJeZaak asks for. Keep this list in sync with the
 * texts in `permissionInfo` and the native strings in app.json.
 */
export type PermissionKind = 'camera' | 'notifications';

/**
 * - `granted`: allowed.
 * - `undetermined`: never asked; requesting shows the system dialog.
 * - `denied`: refused, but the system dialog can still be shown again.
 * - `blocked`: refused for good; only the device settings can change it.
 * - `unavailable`: not supported on this platform (e.g. reminders on web).
 */
export type PermissionState = 'granted' | 'undetermined' | 'denied' | 'blocked' | 'unavailable';

export interface PermissionInfo {
  title: string;
  description: string;
  /** Shown when the user refused and must use the device settings. */
  blockedMessage: string;
}

export const permissionInfo: Record<PermissionKind, PermissionInfo> = {
  camera: {
    title: 'Camera',
    description: 'Om je boete, brief of contract te fotograferen, zodat wij het kunnen lezen.',
    blockedMessage:
      'Je hebt FixJeZaak geen toegang tot de camera gegeven. Zet dit aan in je instellingen, of kies een bestand.',
  },
  notifications: {
    title: 'Meldingen',
    description: 'Zodat we je op tijd herinneren aan deadlines, zoals de termijn voor een bezwaar.',
    blockedMessage:
      'Meldingen staan uit voor FixJeZaak. Zet ze aan in je instellingen om herinneringen voor deadlines te krijgen.',
  },
};

export const ALL_PERMISSIONS: PermissionKind[] = ['camera', 'notifications'];

interface RawPermission {
  granted: boolean;
  status: string;
  canAskAgain: boolean;
}

function toState(raw: RawPermission): PermissionState {
  if (raw.granted) return 'granted';
  if (raw.status === 'undetermined') return 'undetermined';
  return raw.canAskAgain ? 'denied' : 'blocked';
}

function isSupported(kind: PermissionKind): boolean {
  // Local reminders cannot be scheduled in the browser.
  if (kind === 'notifications') return Platform.OS !== 'web';
  return true;
}

export async function getPermissionState(kind: PermissionKind): Promise<PermissionState> {
  if (!isSupported(kind)) return 'unavailable';
  try {
    const raw =
      kind === 'camera'
        ? await ImagePicker.getCameraPermissionsAsync()
        : await Notifications.getPermissionsAsync();
    return toState(raw);
  } catch {
    return 'unavailable';
  }
}

export async function requestPermission(kind: PermissionKind): Promise<PermissionState> {
  if (!isSupported(kind)) return 'unavailable';
  try {
    const raw =
      kind === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await Notifications.requestPermissionsAsync({
            ios: { allowAlert: true, allowBadge: true, allowSound: true },
          });
    return toState(raw);
  } catch {
    return 'unavailable';
  }
}

export async function getAllPermissionStates(): Promise<Record<PermissionKind, PermissionState>> {
  const entries = await Promise.all(
    ALL_PERMISSIONS.map(async (kind) => [kind, await getPermissionState(kind)] as const),
  );
  return Object.fromEntries(entries) as Record<PermissionKind, PermissionState>;
}

export function openAppSettings(): Promise<void> {
  return Linking.openSettings();
}

/**
 * Asks for a permission right before it is needed. Shows the system dialog
 * when that is still possible; when the user refused for good, offers to open
 * the device settings instead. Resolves to whether the permission is granted.
 */
export async function ensurePermission(kind: PermissionKind): Promise<boolean> {
  const current = await getPermissionState(kind);
  if (current === 'granted') return true;
  if (current === 'unavailable') return false;

  const next = current === 'blocked' ? current : await requestPermission(kind);
  if (next === 'granted') return true;

  if (next === 'blocked' && Platform.OS !== 'web') {
    const info = permissionInfo[kind];
    Alert.alert(`Toegang tot ${info.title.toLowerCase()}`, info.blockedMessage, [
      { text: 'Niet nu', style: 'cancel' },
      { text: 'Open instellingen', onPress: () => void openAppSettings() },
    ]);
  }
  return false;
}

export const permissionsService = {
  getPermissionState,
  getAllPermissionStates,
  requestPermission,
  ensurePermission,
  openAppSettings,
};
