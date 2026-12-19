import { useCasesStore } from '@/store/casesStore';
import { useNotificationsStore } from '@/store/notificationsStore';
import type { LegalCase } from '@/types';

import { backendClient } from './backendClient';
import { notificationService } from './notificationService';

function awaitingFiling(c: LegalCase): boolean {
  return (
    c.status === 'ready_to_submit' &&
    Boolean(c.filingRequestedAt && c.backendCaseId && c.generatedDocument?.backendActionId)
  );
}

let running = false;

/**
 * Asks the backend whether a jurist has filed any of the objections the user
 * handed to FixJeZaak; updates those cases and adds an in-app notification.
 * Quietly does nothing when offline: it runs again on the next trigger.
 */
export async function syncFilingStatus(): Promise<void> {
  if (running || !backendClient.isConfigured) return;
  running = true;
  try {
    const pending = useCasesStore.getState().cases.filter(awaitingFiling);
    for (const legalCase of pending) {
      try {
        const action = await backendClient.getAction(
          legalCase.backendCaseId!,
          legalCase.generatedDocument!.backendActionId!,
        );
        if (action.status !== 'submitted') continue;

        const submittedAt = action.payload.submittedAt ?? new Date().toISOString();
        const juristName = action.payload.submittedBy?.name;
        useCasesStore.getState().markFiledByFixJeZaak(legalCase.id, {
          submittedAt,
          juristName,
          note: action.payload.juristNote,
        });
        useNotificationsStore.getState().addNotification(
          notificationService.createNotification({
            type: 'systeem',
            title: 'Je bezwaar is ingediend',
            body: `${juristName ?? 'FixJeZaak'} heeft je bezwaar voor "${legalCase.title}" namens jou ingediend.`,
            caseId: legalCase.id,
          }),
        );
      } catch {
        // Offline or the backend is down: try again later.
      }
    }
  } finally {
    running = false;
  }
}
