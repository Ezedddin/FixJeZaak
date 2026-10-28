import { OAuth2Client } from 'google-auth-library';
import { env } from '../env.js';

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

const client = new OAuth2Client();

/**
 * Checks a Google ID token from the app: signature, expiry, issuer, and that
 * it was issued for one of our own client ids. Returns null for anything that
 * doesn't pass, including accounts whose e-mail Google hasn't verified.
 */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity | null> {
  if (env.googleClientIds.length === 0) throw new Error('google_not_configured');
  try {
    const ticket = await client.verifyIdToken({ idToken, audience: env.googleClientIds });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email || !payload.email_verified) return null;
    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name || payload.email.split('@')[0],
      picture: payload.picture,
    };
  } catch {
    return null;
  }
}
