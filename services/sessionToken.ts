import * as SecureStore from 'expo-secure-store';

/** The backend session token lives in the device keychain/keystore, not in
 * AsyncStorage with the rest of the app state. */
const KEY = 'fixjezaak.session';

export async function loadSessionToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function saveSessionToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, token);
}

export async function clearSessionToken(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}
