import { env } from '../env.js';

const RESEND_URL = 'https://api.resend.com/emails';

export interface MailAttachment {
  filename: string;
  /** Plain text content; sent base64-encoded. */
  text: string;
}

export interface Mail {
  to: string[];
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  attachments?: MailAttachment[];
  /** Resend drops a second send with the same key, so a retry never mails twice. */
  idempotencyKey?: string;
}

export function isMailConfigured(): boolean {
  return Boolean(env.resendApiKey && env.mailFrom);
}

/** Sends one e-mail through the Resend REST API. Throws on failure. */
export async function sendMail(mail: Mail): Promise<{ id: string }> {
  if (!isMailConfigured()) throw new Error('mail_not_configured');
  if (mail.to.length === 0) throw new Error('mail_no_recipients');

  const response = await fetch(RESEND_URL, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.resendApiKey}`,
      'content-type': 'application/json',
      ...(mail.idempotencyKey ? { 'idempotency-key': mail.idempotencyKey } : {}),
    },
    body: JSON.stringify({
      from: env.mailFrom,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
      ...(mail.attachments?.length
        ? {
            attachments: mail.attachments.map((a) => ({
              filename: a.filename,
              content: Buffer.from(a.text, 'utf8').toString('base64'),
            })),
          }
        : {}),
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`resend_${response.status}: ${body.slice(0, 300)}`);
  }
  return (await response.json()) as { id: string };
}
