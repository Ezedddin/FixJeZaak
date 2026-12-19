import type { AuthorityResponse } from '@prisma/client';

export const RESPONSE_KINDS = ['ontvangstbevestiging', 'verzoek_om_informatie', 'uitstel', 'beslissing'] as const;
export const RESPONSE_OUTCOMES = ['gegrond', 'deels_gegrond', 'ongegrond'] as const;

/** What the app (and the juristen website) get: never the storage path. */
export function publicResponse(response: AuthorityResponse) {
  return {
    id: response.id,
    caseId: response.caseId,
    actionId: response.actionId,
    kind: response.kind,
    outcome: response.outcome,
    summary: response.summary,
    nextSteps: (response.nextSteps as string[] | null) ?? [],
    amountSaved: response.amountSaved,
    receivedAt: response.receivedAt,
    juristName: response.juristName,
    file: response.storagePath ? { name: response.fileName, mimeType: response.fileMime } : null,
    createdAt: response.createdAt,
  };
}
