import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface SettingsState {
  /** The permissions intro after onboarding was shown (granted or skipped). */
  hasSeenPermissionsIntro: boolean;
  /** Local reminders before case deadlines (needs the notifications permission). */
  deadlineReminders: boolean;
  /** Consent to let the AI process the case file. */
  aiProcessing: boolean;
  /** Consent to receive marketing messages. */
  marketing: boolean;
  setHasSeenPermissionsIntro: (value: boolean) => void;
  setDeadlineReminders: (value: boolean) => void;
  setAiProcessing: (value: boolean) => void;
  setMarketing: (value: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      hasSeenPermissionsIntro: false,
      deadlineReminders: true,
      aiProcessing: true,
      marketing: false,
      setHasSeenPermissionsIntro: (value) => set({ hasSeenPermissionsIntro: value }),
      setDeadlineReminders: (value) => set({ deadlineReminders: value }),
      setAiProcessing: (value) => set({ aiProcessing: value }),
      setMarketing: (value) => set({ marketing: value }),
    }),
    {
      name: 'fixjezaak/settings',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
