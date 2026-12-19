import type { Action, Booking, Mandate } from '@prisma/client';
import { env } from '../env.js';
import { verificationCode } from '../mandate/template.js';
import { PROFESSIONALS } from '../professionals.js';
import { isMailConfigured, sendMail } from './resend.js';

/** Parses JURIST_EMAILS ("jurist_hasan=a@x.nl,jurist_ezeddin=b@x.nl"). */
export function juristEmailMap(raw: string = env.juristEmails): Map<string, string> {
  const map = new Map<string, string>();
  for (const pair of raw.split(',')) {
    const [id, email] = pair.split('=').map((s) => s?.trim());
    if (id && email && email.includes('@')) map.set(id, email);
  }
  return map;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Paragraphs of plain text → simple HTML, with all user content escaped. */
function toHtml(blocks: string[]): string {
  return blocks
    .map((block) => `<p style="margin:0 0 12px">${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat('nl-NL', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'Europe/Amsterdam',
  }).format(date);
}

/** Never lets a mail problem break the request that triggered it. */
async function deliver(label: string, run: () => Promise<unknown>): Promise<boolean> {
  if (!isMailConfigured()) return false;
  try {
    await run();
    return true;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`[mail] ${label} could not be sent:`, (error as Error).message);
    return false;
  }
}

interface LetterPayload {
  recipient?: string;
  paragraphs?: string[];
}

/**
 * Tells all juristen that a user asked FixJeZaak to file an approved letter,
 * with the letter and the signed machtiging attached.
 */
export function notifySubmissionRequested(action: Action, mandate: Mandate): Promise<boolean> {
  return deliver(`submission request ${action.id}`, async () => {
    const to = [...new Set(juristEmailMap().values())];
    if (to.length === 0) throw new Error('JURIST_EMAILS is empty');

    const payload = (action.payload as LetterPayload | null) ?? {};
    const letter = (payload.paragraphs ?? []).join('\n\n');
    const recipient = payload.recipient ?? mandate.authority;
    const code = verificationCode(mandate.textHash);

    const summary = [
      `${mandate.fullName} vraagt FixJeZaak om een goedgekeurd bezwaar in te dienen.`,
      [
        `Instantie: ${recipient}`,
        `Onderwerp: ${mandate.subject}`,
        ...(mandate.reference ? [`Kenmerk: ${mandate.reference}`] : []),
        `Adres: ${mandate.address}, ${mandate.postcode} ${mandate.city}`,
        `Machtiging ondertekend: ${formatDateTime(mandate.signedAt)} (verificatiecode ${code})`,
        `Dossier: ${action.caseId} · brief: ${action.id}`,
      ].join('\n'),
      'De goedgekeurde brief en de ondertekende machtiging zitten als bijlage bij deze e-mail. Dien het bezwaar in en stuur de machtiging mee.',
    ];

    await sendMail({
      to,
      subject: `Bezwaar indienen: ${mandate.fullName} – ${recipient}${mandate.reference ? ` (${mandate.reference})` : ''}`,
      text: [...summary, '— Brief —', letter].join('\n\n'),
      html: toHtml(summary) + '<hr>' + toHtml(payload.paragraphs ?? []),
      attachments: [
        { filename: `bezwaar-${action.id}.txt`, text: letter },
        { filename: `machtiging-${code}.txt`, text: `${mandate.text}\n\nVerificatiecode: ${code}` },
      ],
      idempotencyKey: `submission-${action.id}-${mandate.id}`,
    });
  });
}

const OPTION_LABELS: Record<string, string> = {
  '15min': 'Gesprek van 15 minuten',
  '30min': 'Gesprek van 30 minuten',
  volledige_review: 'Volledige review',
};

/** Tells the chosen jurist (or all, if no address is set for them) about a booking. */
export function notifyBookingCreated(booking: Booking): Promise<boolean> {
  return deliver(`booking ${booking.id}`, async () => {
    const emails = juristEmailMap();
    const own = emails.get(booking.professionalId);
    const to = own ? [own] : [...new Set(emails.values())];
    if (to.length === 0) throw new Error('JURIST_EMAILS is empty');

    const jurist = PROFESSIONALS.find((p) => p.id === booking.professionalId)?.name ?? booking.professionalId;
    const blocks = [
      `Nieuwe aanvraag voor ${jurist}: ${OPTION_LABELS[booking.option] ?? booking.option}.`,
      [
        `Naam: ${booking.name}`,
        `E-mail: ${booking.email}`,
        ...(booking.phone ? [`Telefoon: ${booking.phone}`] : []),
        `Aangevraagd: ${formatDateTime(booking.createdAt)}`,
      ].join('\n'),
      `Vraag:\n${booking.question}`,
      'Beantwoord deze e-mail om direct contact op te nemen met de gebruiker.',
    ];

    await sendMail({
      to,
      subject: `Nieuwe aanvraag: ${booking.name} – ${OPTION_LABELS[booking.option] ?? booking.option}`,
      text: blocks.join('\n\n'),
      html: toHtml(blocks),
      replyTo: booking.email,
      idempotencyKey: `booking-${booking.id}`,
    });
  });
}
