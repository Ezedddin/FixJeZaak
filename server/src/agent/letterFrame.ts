import { topicsForCase } from '../knowledge/index.js';
import type { CaseFacts } from '../types.js';

/**
 * The fixed frame of an objection letter: sender, recipient, place and date,
 * subject, salutation, closing and the list of attachments. Built in code so
 * every letter looks the same whichever model wrote it; the model writes only
 * the body.
 */

export type Procedure = 'administratief_beroep' | 'bezwaar_parkeerbelasting' | 'bezwaar_woz' | 'bezwaar';

export function procedureForCase(caseType: string, facts: CaseFacts, description = ''): Procedure {
  const topics = topicsForCase(caseType, facts, description);
  if (topics.includes('verkeersboete')) return 'administratief_beroep';
  if (topics.includes('parkeerbelasting')) return 'bezwaar_parkeerbelasting';
  if (topics.includes('woz')) return 'bezwaar_woz';
  return 'bezwaar';
}

function text(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

/** The procedure as the body's opening sentence must name it. */
export function procedureLabel(procedure: Procedure): string {
  return procedure === 'administratief_beroep' ? 'administratief beroep bij de officier van justitie' : 'bezwaar';
}

function recipientBlock(procedure: Procedure, authority: string | null): string {
  switch (procedure) {
    case 'administratief_beroep':
      return ['Aan de officier van justitie', '[adres zoals vermeld op de beschikking]'].join('\n');
    case 'bezwaar_parkeerbelasting':
      return [`Aan de heffingsambtenaar van ${authority ?? '[gemeente]'}`, '[adres zoals vermeld op de aanslag]'].join('\n');
    default:
      return [`Aan ${authority ?? '[instantie]'}`, '[adres zoals vermeld op het besluit]'].join('\n');
  }
}

function subjectLine(procedure: Procedure): string {
  switch (procedure) {
    case 'administratief_beroep':
      return 'Betreft: administratief beroep tegen beschikking op grond van de Wahv';
    case 'bezwaar_parkeerbelasting':
      return 'Betreft: bezwaar tegen naheffingsaanslag parkeerbelasting';
    case 'bezwaar_woz':
      return 'Betreft: bezwaar tegen WOZ-beschikking';
    default:
      return 'Betreft: bezwaar tegen besluit';
  }
}

const PLACEHOLDER_ONLY = /^(\s*(\[[^\]]+\]|[A-Za-zÀ-ÿ ]+:\s*\[[^\]]+\])\s*[,]?\s*)+$/;
const HEADER_START = /^(aan[: ]|betreft|onderwerp|kenmerk|geachte|t\.a\.v\.)/i;
const CLOSING_START = /^(hoogachtend|met vriendelijke groet|met hoogachting|bijlagen?:)/i;

/**
 * Removes a header or closing the model wrote despite the instructions, so
 * the frame does not appear twice. Only whole paragraphs at the very start or
 * end are dropped, and only when they look like frame, not argument.
 */
export function stripFrame(paragraphs: string[]): string[] {
  const result = [...paragraphs];
  while (result.length > 1 && (PLACEHOLDER_ONLY.test(result[0]) || HEADER_START.test(result[0].trim()))) result.shift();
  while (result.length > 1) {
    const last = result[result.length - 1].trim();
    if (PLACEHOLDER_ONLY.test(last) || CLOSING_START.test(last)) result.pop();
    else break;
  }
  return result;
}

const ATTACHMENT_MARKER = /\[bijlage:\s*([^\]]+)\]/gi;

/**
 * Numbers the "[bijlage: ...]" markers in the body. Bijlage 1 is always a copy
 * of the decision; each marker becomes "(bijlage n)" in the text.
 */
export function numberAttachments(body: string[]): { body: string[]; attachments: string[] } {
  const attachments = ['kopie van het besluit waartegen dit stuk is gericht'];
  const numbered = body.map((paragraph) =>
    paragraph.replace(ATTACHMENT_MARKER, (_match, description: string) => {
      const clean = description.trim().replace(/[.;,]+$/, '');
      let index = attachments.findIndex((a) => a.toLowerCase() === clean.toLowerCase());
      if (index === -1) {
        attachments.push(clean);
        index = attachments.length - 1;
      }
      return `(bijlage ${index + 1})`;
    }),
  );
  return { body: numbered, attachments };
}

export function buildLetter(input: {
  procedure: Procedure;
  facts: CaseFacts;
  body: string[];
}): { paragraphs: string[]; attachments: string[] } {
  const { procedure, facts } = input;
  const authority = text(facts.authority?.value);
  const reference = text(facts.reference_number?.value);

  const sender = ['[naam]', '[adres]', '[postcode en woonplaats]'];
  if (procedure === 'administratief_beroep') sender.push('Kenteken: [kenteken]');

  const subject = [subjectLine(procedure)];
  const referenceLabel = procedure === 'administratief_beroep' ? 'CJIB-nummer / beschikkingsnummer' : 'Kenmerk';
  subject.push(`${referenceLabel}: ${reference ?? '[kenmerk zoals vermeld op het besluit]'}`);

  const { body, attachments } = numberAttachments(stripFrame(input.body));
  const attachmentList = ['Bijlagen:', ...attachments.map((a, i) => `${i + 1}. ${a}`)].join('\n');

  return {
    paragraphs: [
      sender.join('\n'),
      recipientBlock(procedure, authority),
      '[woonplaats], [datum]',
      subject.join('\n'),
      'Geachte heer/mevrouw,',
      ...body,
      ['Hoogachtend,', '[handtekening]', '[naam]'].join('\n'),
      attachmentList,
    ],
    attachments,
  };
}
