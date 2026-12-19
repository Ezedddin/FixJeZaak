import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { MandatePrincipalDetails } from '@/types';

interface SettingsState {
  /** The permissions intro after onboarding was shown (granted or skipped). */
  hasSeenPermissionsIntro: boolean;
  /** Local reminders before case deadlines (needs the notifications permission). */
  deadlineReminders: boolean;
  /** Consent to let the AI process the case file. */
  aiProcessing: boolean;
  /** Consent to receive marketing messages. */
  marketing: boolean;
  /** Personal details from the last signed machtiging, to prefill the next one. */
  mandateDetails: MandatePrincipalDetails | null;
  setHasSeenPermissionsIntro: (value: boolean) => void;
  setDeadlineReminders: (value: boolean) => void;
  setAiProcessing: (value: boolean) => void;
  setMarketing: (value: boolean) => void;
  setMandateDetails: (value: MandatePrincipalDetails | null) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      hasSeenPermissionsIntro: false,
      deadlineReminders: true,
      aiProcessing: true,
      marketing: false,
      mandateDetails: null,
      setHasSeenPermissionsIntro: (value) => set({ hasSeenPermissionsIntro: value }),
      setDeadlineReminders: (value) => set({ deadlineReminders: value }),
      setAiProcessing: (value) => set({ aiProcessing: value }),
      setMarketing: (value) => set({ marketing: value }),
      setMandateDetails: (value) => set({ mandateDetails: value }),
    }),
    {
      name: 'fixjezaak/settings',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
