export type AuthorityResponseKind = 'ontvangstbevestiging' | 'verzoek_om_informatie' | 'uitstel' | 'beslissing';
export type AuthorityResponseOutcome = 'gegrond' | 'deels_gegrond' | 'ongegrond';

/** A letter from the authority about an objection FixJeZaak filed, as entered by a jurist. */
export interface CaseResponse {
  id: string;
  kind: AuthorityResponseKind;
  outcome?: AuthorityResponseOutcome;
  /** Plain-language explanation written by the jurist. */
  summary: string;
  nextSteps: string[];
  amountSaved?: number;
  receivedAt: string;
  juristName: string;
  /** The scanned letter, when the jurist attached it. */
  file?: { name: string; mimeType: string };
}
