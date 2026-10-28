import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json with the Google sign-in plugin, whose iOS URL scheme is the
 * iOS OAuth client id reversed: `123-abc.apps.googleusercontent.com` becomes
 * `com.googleusercontent.apps.123-abc`. Deriving it here keeps
 * EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID the single value to set.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const plugins = [...(config.plugins ?? [])];

  if (iosClientId) {
    const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.replace('.apps.googleusercontent.com', '')}`;
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme }]);
  } else {
    console.warn('[app.config] EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is not set — Google sign-in will not work on iOS.');
  }

  return { ...config, name: config.name ?? 'FixJeZaak', slug: config.slug ?? 'FixJeZaak', plugins };
};
