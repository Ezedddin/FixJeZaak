import { createHash } from 'node:crypto';
import { env } from '../env.js';

/** Bump when the wording changes; stored with every signed mandate. */
export const MANDATE_VERSION = '2026-12-v1';

export interface MandatePrincipal {
  fullName: string;
  dateOfBirth?: string; // YYYY-MM-DD
  address: string;
  postcode: string;
  city: string;
}

export interface MandateScope {
  authority: string;
  subject: string;
  reference?: string;
}

const DATE_FORMAT = new Intl.DateTimeFormat('nl-NL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Amsterdam',
});

function formatDate(date: Date): string {
  return DATE_FORMAT.format(date);
}

function formatBirthDate(value: string): string {
  // Parse as a calendar date, not a UTC instant, so the day never shifts.
  const [y, m, d] = value.split('-').map(Number);
  return formatDate(new Date(Date.UTC(y, m - 1, d, 12)));
}

export function normalizePostcode(postcode: string): string {
  const compact = postcode.replace(/\s+/g, '').toUpperCase();
  return `${compact.slice(0, 4)} ${compact.slice(4)}`;
}

/** The agent as it appears in the text: name plus legal details, if configured. */
function agentLine(): string {
  return env.mandateAgentDetails
    ? `${env.mandateAgentName} (${env.mandateAgentDetails})`
    : env.mandateAgentName;
}

/**
 * Renders the machtiging text. Deterministic for the same input, so the
 * preview the user reads is exactly what gets stored when they sign. Without
 * `signature` it renders the preview (no signature line yet).
 */
export function renderMandateText(
  caseId: string,
  principal: MandatePrincipal,
  scope: MandateScope,
  signedAt: Date,
  signature?: string,
): string {
  const subject = scope.reference ? `${scope.subject} met kenmerk ${scope.reference}` : scope.subject;
  const lines = [
    'MACHTIGING',
    '',
    'Ondergetekende,',
    `Naam: ${principal.fullName}`,
    ...(principal.dateOfBirth ? [`Geboortedatum: ${formatBirthDate(principal.dateOfBirth)}`] : []),
    `Adres: ${principal.address}, ${normalizePostcode(principal.postcode)} ${principal.city}`,
    '',
    `machtigt hierbij ${agentLine()} (hierna: de gemachtigde) om namens ondergetekende:`,
    `1. een bezwaarschrift in te dienen bij ${scope.authority} tegen ${subject};`,
    '2. alle correspondentie over dit bezwaar te voeren en de daarbij horende stukken te ontvangen;',
    '3. zo nodig aanvullende gegevens en stukken aan te leveren die nodig zijn voor de behandeling van dit bezwaar.',
    '',
    'Deze machtiging geldt alleen voor de hierboven genoemde zaak. De gemachtigde dient alleen een bezwaarschrift in waarvan ondergetekende de tekst heeft goedgekeurd. Ondergetekende kan deze machtiging op elk moment intrekken.',
    '',
    `Plaats: ${principal.city}`,
    `Datum: ${formatDate(signedAt)}`,
    `Dossiernummer ${env.mandateAgentName}: ${caseId}`,
  ];
  if (signature) {
    lines.push(`Elektronisch ondertekend door: ${signature}`);
  }
  return lines.join('\n');
}

export function hashText(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Short code that identifies the signed text; shown below the machtiging. */
export function verificationCode(textHash: string): string {
  return textHash.slice(0, 12).toUpperCase().replace(/(.{4})(?=.)/g, '$1-');
}
