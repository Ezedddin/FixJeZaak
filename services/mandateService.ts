import type { CaseMandate } from '@/types';
import { useAuthStore } from '@/store/authStore';

import { BackendHttpError, backendClient, type BackendMandate, type MandateDetails } from './backendClient';
import type { ServiceResult } from './caseService';

const UNREACHABLE =
  'FixJeZaak kan de server op dit moment niet bereiken. Controleer je internetverbinding en probeer het opnieuw.';
const NOT_LINKED =
  'Deze zaak staat nog niet op de FixJeZaak-server, dus we kunnen nog geen machtiging vastleggen. Probeer het later opnieuw.';

const ERROR_MESSAGES: Record<string, string> = {
  signature_mismatch: 'Typ je naam precies zoals hierboven bij "Volledige naam".',
  not_case_owner: 'Deze zaak hoort bij een ander account.',
  mandate_required: 'Onderteken eerst de machtiging.',
  action_not_approved: 'Keur eerst de brief goed.',
  case_not_found: NOT_LINKED,
};

function messageFor(error: unknown, fallback: string): string {
  if (error instanceof BackendHttpError) {
    if (error.code && ERROR_MESSAGES[error.code]) return ERROR_MESSAGES[error.code];
    if (error.code === 'invalid_request') return 'Controleer de ingevulde gegevens.';
    return fallback;
  }
  return UNREACHABLE;
}

function toCaseMandate(mandate: BackendMandate): CaseMandate {
  return {
    id: mandate.id,
    fullName: mandate.fullName,
    authority: mandate.authority,
    subject: mandate.subject,
    reference: mandate.reference ?? undefined,
    text: mandate.text,
    verificationCode: mandate.verificationCode,
    signedAt: mandate.signedAt,
    revokedAt: mandate.revokedAt ?? undefined,
  };
}

/** The text to share or attach: the signed text plus how to verify it. */
export function mandateShareText(mandate: CaseMandate): string {
  return `${mandate.text}\n\nVerificatiecode: ${mandate.verificationCode}`;
}

async function preview(backendCaseId: string | undefined, details: MandateDetails): Promise<ServiceResult<string>> {
  if (!backendCaseId) return { ok: false, message: NOT_LINKED };
  try {
    const result = await backendClient.previewMandate(backendCaseId, details);
    return { ok: true, value: result.text };
  } catch (error) {
    return { ok: false, message: messageFor(error, 'De machtiging kon niet worden opgesteld.') };
  }
}

async function sign(
  backendCaseId: string | undefined,
  details: MandateDetails,
  signatureName: string,
): Promise<ServiceResult<CaseMandate>> {
  if (!backendCaseId) return { ok: false, message: NOT_LINKED };
  const userId = useAuthStore.getState().user?.id ?? 'demo-user';
  try {
    const result = await backendClient.signMandate(backendCaseId, {
      ...details,
      userId,
      signatureName,
      consent: true,
    });
    return { ok: true, value: toCaseMandate(result.mandate) };
  } catch (error) {
    return { ok: false, message: messageFor(error, 'Ondertekenen is niet gelukt. Probeer het opnieuw.') };
  }
}

async function revoke(backendCaseId: string | undefined, mandateId: string): Promise<ServiceResult<null>> {
  if (!backendCaseId) return { ok: false, message: NOT_LINKED };
  try {
    await backendClient.revokeMandate(backendCaseId, mandateId);
    return { ok: true, value: null };
  } catch (error) {
    return { ok: false, message: messageFor(error, 'Intrekken is niet gelukt. Probeer het opnieuw.') };
  }
}

async function requestFiling(
  backendCaseId: string | undefined,
  backendActionId: string | undefined,
): Promise<ServiceResult<null>> {
  if (!backendCaseId || !backendActionId) return { ok: false, message: NOT_LINKED };
  try {
    await backendClient.requestSubmission(backendCaseId, backendActionId);
    return { ok: true, value: null };
  } catch (error) {
    return { ok: false, message: messageFor(error, 'Het indienen kon niet worden aangevraagd. Probeer het opnieuw.') };
  }
}

export const mandateService = { preview, sign, revoke, requestFiling };
