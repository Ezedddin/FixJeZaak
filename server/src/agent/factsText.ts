import type { CaseFacts } from '../types.js';

/**
 * Labels for case facts as the model sees them. The extracted "date" can be
 * the date of the offence or of the decision, so the label says so: a letter
 * must not call it the dagtekening of the decision.
 */
const PROMPT_LABELS: Record<string, string> = {
  authority: 'Instantie',
  offence: 'Gedraging volgens de instantie',
  date: 'Datum op het document (pleegdatum of datum van het besluit; niet zeker welke, dus niet "dagtekening" noemen)',
  location: 'Locatie',
  measured_speed: 'Gemeten snelheid (km/u)',
  allowed_speed: 'Toegestane snelheid volgens de instantie (km/u)',
  corrected_speed: 'Gecorrigeerde snelheid volgens de instantie (km/u)',
  fine_amount: 'Bedrag (euro)',
  reference_number: 'Kenmerk / CJIB-nummer',
  objection_deadline: 'Uiterste datum bezwaar of beroep',
};

export function factsForPrompt(facts: CaseFacts, opts: { markUnconfirmed?: boolean } = {}): string {
  const entries = Object.entries(facts);
  if (entries.length === 0) return 'geen';
  return entries
    .map(([key, fact]) => {
      const extra = opts.markUnconfirmed && fact.needsConfirmation ? ', nog niet bevestigd' : '';
      return `- ${PROMPT_LABELS[key] ?? key}: ${fact.value} (bron: ${fact.source}${extra})`;
    })
    .join('\n');
}
