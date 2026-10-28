import Constants, { ExecutionEnvironment } from 'expo-constants';

/**
 * Native Google sign-in. The library needs native code that Expo Go doesn't
 * have — it throws as soon as it is imported there — so it is only loaded
 * inside these functions, after checking we're in a development or store
 * build.
 */

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

export type GoogleSignInResult =
  | { ok: true; idToken: string }
  | { ok: false; reason: 'cancelled' | 'expo_go' | 'not_configured' | 'play_services' | 'failed' };

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

let configured = false;

function loadModule(): GoogleSigninModule | null {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@react-native-google-signin/google-signin') as GoogleSigninModule;
}

function configure(google: GoogleSigninModule) {
  if (configured) return;
  // The web client id makes Google issue an ID token addressed to our server,
  // which is what the backend verifies.
  google.GoogleSignin.configure({ webClientId: WEB_CLIENT_ID, iosClientId: IOS_CLIENT_ID });
  configured = true;
}

export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  const google = loadModule();
  if (!google) return { ok: false, reason: 'expo_go' };
  if (!WEB_CLIENT_ID) return { ok: false, reason: 'not_configured' };

  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = google;
  configure(google);

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return { ok: false, reason: 'cancelled' };
    if (!response.data.idToken) return { ok: false, reason: 'failed' };
    return { ok: true, idToken: response.data.idToken };
  } catch (error) {
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) {
        return { ok: false, reason: 'cancelled' };
      }
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) return { ok: false, reason: 'play_services' };
    }
    return { ok: false, reason: 'failed' };
  }
}

/** Forgets the Google account on this device, so the next sign-in shows the
 * account picker again. Best-effort. */
export async function signOutOfGoogle(): Promise<void> {
  const google = loadModule();
  if (!google || !WEB_CLIENT_ID) return;
  configure(google);
  await google.GoogleSignin.signOut().catch(() => undefined);
}
