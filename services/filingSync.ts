import { useCasesStore } from '@/store/casesStore';
import { useNotificationsStore } from '@/store/notificationsStore';
import type { CaseResponse, LegalCase } from '@/types';

import { backendClient, type BackendResponse } from './backendClient';
import { notificationService } from './notificationService';

/** Handed to FixJeZaak, not yet filed by a jurist. */
function awaitingFiling(c: LegalCase): boolean {
  return (
    c.status === 'ready_to_submit' &&
    Boolean(c.filingRequestedAt && c.backendCaseId && c.generatedDocument?.backendActionId)
  );
}

/** Filed by FixJeZaak and still open: the authority may still answer. */
function awaitingResponse(c: LegalCase): boolean {
  return (
    Boolean(c.filingRequestedAt && c.backendCaseId) &&
    (c.status === 'waiting_response' || c.status === 'response_received')
  );
}

/** Whether the app should keep checking the backend for this case. */
export function needsFilingSync(c: LegalCase): boolean {
  return awaitingFiling(c) || awaitingResponse(c);
}

function toCaseResponse(r: BackendResponse): CaseResponse {
  return {
    id: r.id,
    kind: r.kind,
    outcome: r.outcome ?? undefined,
    summary: r.summary,
    nextSteps: r.nextSteps,
    amountSaved: r.amountSaved ?? undefined,
    receivedAt: r.receivedAt,
    juristName: r.juristName,
    file: r.file ? { name: r.file.name ?? 'Brief', mimeType: r.file.mimeType ?? '' } : undefined,
  };
}

function notificationText(r: CaseResponse, caseTitle: string): { title: string; body: string } {
  switch (r.kind) {
    case 'ontvangstbevestiging':
      return { title: 'Je bezwaar is ontvangen', body: `De instantie heeft je bezwaar voor "${caseTitle}" ontvangen.` };
    case 'uitstel':
      return { title: 'Beslissing uitgesteld', body: `De instantie neemt meer tijd voor "${caseTitle}".` };
    case 'verzoek_om_informatie':
      return { title: 'Er is meer informatie nodig', body: `De instantie vraagt om extra informatie voor "${caseTitle}".` };
    default:
      if (r.outcome === 'ongegrond') return { title: 'Je bezwaar is afgewezen', body: `Bekijk de beslissing over "${caseTitle}" en wat je nu kunt doen.` };
      if (r.outcome === 'deels_gegrond') return { title: 'Je bezwaar is deels gegrond', body: `Er is een beslissing over "${caseTitle}".` };
      return { title: 'Je bezwaar is gegrond! 🎉', body: `Goed nieuws over "${caseTitle}".` };
  }
}

function notify(caseId: string, title: string, body: string) {
  useNotificationsStore
    .getState()
    .addNotification(notificationService.createNotification({ type: 'reactie', title, body, caseId }));
}

async function syncFiling(legalCase: LegalCase): Promise<void> {
  const action = await backendClient.getAction(legalCase.backendCaseId!, legalCase.generatedDocument!.backendActionId!);
  if (action.status !== 'submitted') return;
  const submittedAt = action.payload.submittedAt ?? new Date().toISOString();
  const juristName = action.payload.submittedBy?.name;
  useCasesStore.getState().markFiledByFixJeZaak(legalCase.id, { submittedAt, juristName, note: action.payload.juristNote });
  useNotificationsStore.getState().addNotification(
    notificationService.createNotification({
      type: 'systeem',
      title: 'Je bezwaar is ingediend',
      body: `${juristName ?? 'FixJeZaak'} heeft je bezwaar voor "${legalCase.title}" namens jou ingediend.`,
      caseId: legalCase.id,
    }),
  );
}

async function syncResponses(caseId: string): Promise<void> {
  const legalCase = useCasesStore.getState().cases.find((c) => c.id === caseId);
  if (!legalCase || !awaitingResponse(legalCase)) return;
  const known = new Set((legalCase.responses ?? []).map((r) => r.id));
  const fresh = (await backendClient.listResponses(legalCase.backendCaseId!)).map(toCaseResponse).filter((r) => !known.has(r.id));
  if (fresh.length === 0) return;
  useCasesStore.getState().addResponses(legalCase.id, fresh);
  for (const response of fresh) {
    const text = notificationText(response, legalCase.title);
    notify(legalCase.id, text.title, text.body);
  }
}

let running = false;

/**
 * Asks the backend whether a jurist filed an objection the user handed to
 * FixJeZaak, and whether the authority has answered. Updates those cases and
 * adds in-app notifications. Quietly does nothing when offline: it runs again
 * on the next trigger.
 */
export async function syncFilingStatus(): Promise<void> {
  if (running || !backendClient.isConfigured) return;
  running = true;
  try {
    const cases = useCasesStore.getState().cases.filter(needsFilingSync);
    for (const legalCase of cases) {
      try {
        if (awaitingFiling(legalCase)) await syncFiling(legalCase);
        await syncResponses(legalCase.id);
      } catch {
        // Offline or the backend is down: try again later.
      }
    }
  } finally {
    running = false;
  }
}
