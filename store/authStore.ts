import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { backendClient, setAuthToken, setUnauthorizedHandler, type BackendUser } from '@/services/backendClient';
import { signInWithGoogle as googleSignIn, signOutOfGoogle } from '@/services/googleAuth';
import { clearSessionToken, loadSessionToken, saveSessionToken } from '@/services/sessionToken';
import type { User } from '@/types';

import { useCasesStore } from './casesStore';
import { useDocumentsStore } from './documentsStore';
import { useIntakeStore } from './intakeStore';
import { useNotificationsStore } from './notificationsStore';

export type AuthResult = { ok: true } | { ok: false; message?: string };

interface AuthState {
  hasCompletedOnboarding: boolean;
  isAuthenticated: boolean;
  user: User | null;
  /** The account the cases and documents on this device belong to. Kept after
   * logout, so the same person signing back in finds their cases again while
   * someone else signing in on this device starts empty. */
  localDataOwnerId?: string;
  hasHydrated: boolean;
  completeOnboarding: () => void;
  signInWithGoogle: () => Promise<AuthResult>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<AuthResult>;
  setHasHydrated: (value: boolean) => void;
}

const SIGN_IN_MESSAGES = {
  expo_go: 'Inloggen met Google werkt niet in Expo Go. Open de app via een development build.',
  not_configured: 'Inloggen met Google is nog niet ingesteld in deze versie van de app.',
  play_services: 'Google Play-services zijn niet beschikbaar of verouderd op dit toestel.',
  failed: 'Inloggen met Google is niet gelukt. Probeer het opnieuw.',
} as const;

function toUser(user: BackendUser): User {
  const parts = user.name.trim().split(/\s+/);
  const initials = (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : user.name.slice(0, 2)).toUpperCase();
  return { id: user.id, name: user.name, initials, email: user.email, createdAt: user.createdAt };
}

function clearLocalData() {
  useCasesStore.setState({ cases: [] });
  useDocumentsStore.setState({ vaultDocuments: [] });
  useNotificationsStore.setState({ notifications: [] });
  useIntakeStore.getState().reset();
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      hasCompletedOnboarding: false,
      isAuthenticated: false,
      user: null,
      localDataOwnerId: undefined,
      hasHydrated: false,
      completeOnboarding: () => set({ hasCompletedOnboarding: true }),

      signInWithGoogle: async () => {
        const google = await googleSignIn();
        if (!google.ok) {
          return google.reason === 'cancelled' ? { ok: false } : { ok: false, message: SIGN_IN_MESSAGES[google.reason] };
        }

        let session: { token: string; user: BackendUser };
        try {
          session = await backendClient.signInWithGoogle(google.idToken);
        } catch {
          return { ok: false, message: 'De FixJeZaak-server is niet bereikbaar. Controleer je internetverbinding.' };
        }
        await saveSessionToken(session.token);
        setAuthToken(session.token);

        const owner = get().localDataOwnerId;
        if (owner && owner !== session.user.id) {
          clearLocalData();
        } else if (!owner) {
          // Cases from before accounts existed belong to whoever signs in
          // first, but their backend links point at the old anonymous cases
          // the server no longer lets anyone open. Dropping the link makes
          // the app create a fresh backend case on next use.
          useCasesStore.setState((state) => ({
            cases: state.cases.map((c) => ({ ...c, backendCaseId: undefined })),
          }));
        }

        set({
          isAuthenticated: true,
          hasCompletedOnboarding: true,
          user: toUser(session.user),
          localDataOwnerId: session.user.id,
        });
        return { ok: true };
      },

      logout: async () => {
        await backendClient.logout().catch(() => undefined);
        await signOutOfGoogle();
        await clearSessionToken();
        setAuthToken(null);
        set({ isAuthenticated: false, user: null });
      },

      deleteAccount: async () => {
        try {
          await backendClient.deleteAccount();
        } catch {
          return { ok: false, message: 'Je account kon niet worden verwijderd. Controleer je internetverbinding en probeer het opnieuw.' };
        }
        clearLocalData();
        await signOutOfGoogle();
        await clearSessionToken();
        setAuthToken(null);
        set({ isAuthenticated: false, user: null, localDataOwnerId: undefined });
        return { ok: true };
      },

      setHasHydrated: (value) => set({ hasHydrated: value }),
    }),
    {
      name: 'fixjezaak/auth',
      storage: createJSONStorage(() => AsyncStorage),
      // v1: accounts are Google accounts on the server; local-only users from
      // earlier versions have to sign in once.
      version: 1,
      migrate: (persisted) => {
        const state = persisted as Partial<AuthState>;
        return { hasCompletedOnboarding: state.hasCompletedOnboarding ?? false, isAuthenticated: false, user: null } as AuthState;
      },
      partialize: (state) => ({
        hasCompletedOnboarding: state.hasCompletedOnboarding,
        isAuthenticated: state.isAuthenticated,
        user: state.user,
        localDataOwnerId: state.localDataOwnerId,
      }),
      // The session token lives in secure storage; only once it is loaded
      // (or found missing) does the app know whether the user is signed in.
      onRehydrateStorage: () => (state) => {
        void loadSessionToken().then((token) => {
          setAuthToken(token);
          if (!token) useAuthStore.setState({ isAuthenticated: false, user: null });
          state?.setHasHydrated(true);
        });
      },
    },
  ),
);

// The server rejected the session (expired, or logged out elsewhere).
setUnauthorizedHandler(() => {
  void clearSessionToken();
  setAuthToken(null);
  useAuthStore.setState({ isAuthenticated: false, user: null });
});
