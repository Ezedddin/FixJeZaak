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

const SIX_WEEKS_MS = 42 * 24 * 60 * 60 * 1000;

function parseDate(value: unknown): Date | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) return new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(trimmed);
  if (match) return new Date(Date.UTC(+match[3], +match[2] - 1, +match[1]));
  return null;
}

export type DeadlineStatus = 'verstreken' | 'mogelijk_verstreken' | 'loopt_nog' | 'onbekend';

/**
 * Deterministic deadline check, so the model does not have to do date
 * arithmetic. A stated deadline in the past is certain; a document date more
 * than six weeks ago only means the deadline may have passed, because that
 * date can be the offence date rather than the publication of the decision.
 */
export function deadlineStatus(facts: CaseFacts, today: Date = new Date()): DeadlineStatus {
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const deadline = parseDate(facts.objection_deadline?.value);
  if (deadline) return deadline.getTime() < now ? 'verstreken' : 'loopt_nog';
  const documentDate = parseDate(facts.date?.value);
  if (!documentDate) return 'onbekend';
  return documentDate.getTime() + SIX_WEEKS_MS < now ? 'mogelijk_verstreken' : 'loopt_nog';
}

export function deadlineForPrompt(facts: CaseFacts, today: Date = new Date()): string {
  const label = today.toISOString().slice(0, 10);
  switch (deadlineStatus(facts, today)) {
    case 'verstreken':
      return `Datum vandaag: ${label}. Termijn: de uiterste datum voor bezwaar of beroep is verstreken.`;
    case 'mogelijk_verstreken':
      return `Datum vandaag: ${label}. Termijn: mogelijk verstreken (de datum op het document ligt meer dan zes weken terug, maar het is niet zeker dat dit de datum van bekendmaking is).`;
    case 'loopt_nog':
      return `Datum vandaag: ${label}. Termijn: volgens de gegevens nog niet verstreken.`;
    default:
      return `Datum vandaag: ${label}. Termijn: onbekend.`;
  }
}
