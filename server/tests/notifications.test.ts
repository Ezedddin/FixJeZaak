import supertest from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestCase } from './helpers.js';

const { env } = await import('../src/env.js');
const { db } = await import('../src/db.js');
const { app } = await import('../src/app.js');
const { juristEmailMap, notifyBookingCreated } = await import('../src/notify/juristNotifications.js');

const realFetch = globalThis.fetch;
const fetchMock = vi.fn();

interface SentMail {
  url: string;
  headers: Record<string, string>;
  body: {
    from: string;
    to: string[];
    subject: string;
    text: string;
    html: string;
    reply_to?: string;
    attachments?: Array<{ filename: string; content: string }>;
  };
}

function sentMails(): SentMail[] {
  return fetchMock.mock.calls.map(([url, init]) => ({
    url: String(url),
    headers: init.headers as Record<string, string>,
    body: JSON.parse(init.body as string),
  }));
}

function configureMail() {
  env.resendApiKey = 're_test_key';
  env.mailFrom = 'FixJeZaak <meldingen@fixjezaak.test>';
  env.juristEmails = 'jurist_hasan=hasan@fixjezaak.test, jurist_ezeddin=ezeddin@fixjezaak.test';
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: 'email_1' }), { status: 200 }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  configureMail();
});

afterAll(() => {
  globalThis.fetch = realFetch;
  env.resendApiKey = '';
  env.mailFrom = '';
  env.juristEmails = '';
});

async function caseWithMandateAndApprovedLetter() {
  const legalCase = await createTestCase();
  const action = await db.action.create({
    data: {
      caseId: legalCase.id,
      type: 'prepare_objection',
      status: 'approved',
      payload: { recipient: 'CJIB', paragraphs: ['Geachte heer/mevrouw,', 'Ik maak bezwaar <script>x</script>.'] },
    },
  });
  const signed = await supertest(app).post(`/cases/${legalCase.id}/mandates`).send({
    userId: 'test-user',
    fullName: 'Jan de Vries',
    address: 'Kerkstraat 12',
    postcode: '1017 GC',
    city: 'Amsterdam',
    authority: 'CJIB',
    subject: 'de verkeersboete',
    reference: 'CJIB-123',
    signatureName: 'Jan de Vries',
    consent: true,
  });
  return { legalCase, action, mandate: signed.body.mandate };
}

describe('e-mail to the juristen (Resend)', () => {
  it('parses JURIST_EMAILS and ignores malformed entries', () => {
    const map = juristEmailMap('jurist_hasan=h@x.nl, broken, jurist_ezeddin = e@x.nl,x=notanemail');
    expect([...map.entries()]).toEqual([
      ['jurist_hasan', 'h@x.nl'],
      ['jurist_ezeddin', 'e@x.nl'],
    ]);
  });

  it('mails all juristen the letter and the signed machtiging when filing is requested', async () => {
    const { legalCase, action, mandate } = await caseWithMandateAndApprovedLetter();
    const res = await supertest(app).post(`/cases/${legalCase.id}/actions/${action.id}/request-submission`);
    expect(res.status).toBe(200);

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [mail] = sentMails();
    expect(mail.url).toBe('https://api.resend.com/emails');
    expect(mail.headers.authorization).toBe('Bearer re_test_key');
    expect(mail.headers['idempotency-key']).toBe(`submission-${action.id}-${mandate.id}`);
    expect(mail.body.from).toBe('FixJeZaak <meldingen@fixjezaak.test>');
    expect(mail.body.to).toEqual(['hasan@fixjezaak.test', 'ezeddin@fixjezaak.test']);
    expect(mail.body.subject).toBe('Bezwaar indienen: Jan de Vries – CJIB (CJIB-123)');
    expect(mail.body.text).toContain(`verificatiecode ${mandate.verificationCode}`);

    // User content is escaped in the HTML version.
    expect(mail.body.html).toContain('&lt;script&gt;');
    expect(mail.body.html).not.toContain('<script>');

    const attachments = mail.body.attachments!;
    expect(attachments.map((a) => a.filename)).toEqual([
      `bezwaar-${action.id}.txt`,
      `machtiging-${mandate.verificationCode}.txt`,
    ]);
    const mandateText = Buffer.from(attachments[1].content, 'base64').toString('utf8');
    expect(mandateText).toContain('Elektronisch ondertekend door: Jan de Vries');
    expect(mandateText).toContain(`Verificatiecode: ${mandate.verificationCode}`);
  });

  it('does not mail again when the same filing request is repeated', async () => {
    const { legalCase, action } = await caseWithMandateAndApprovedLetter();
    await supertest(app).post(`/cases/${legalCase.id}/actions/${action.id}/request-submission`);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const again = await supertest(app).post(`/cases/${legalCase.id}/actions/${action.id}/request-submission`);
    expect(again.status).toBe(200);
    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('mails a booking only to the chosen jurist, with reply-to set to the user', async () => {
    const res = await supertest(app).post('/bookings').send({
      userId: 'user_1',
      professionalId: 'jurist_ezeddin',
      option: '15min',
      name: 'Sara',
      email: 'sara@voorbeeld.nl',
      phone: '0612345678',
      question: 'Mag mijn huisbaas de huur zo verhogen?',
    });
    expect(res.status).toBe(201);

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [mail] = sentMails();
    expect(mail.body.to).toEqual(['ezeddin@fixjezaak.test']);
    expect(mail.body.reply_to).toBe('sara@voorbeeld.nl');
    expect(mail.body.subject).toBe('Nieuwe aanvraag: Sara – Gesprek van 15 minuten');
    expect(mail.body.text).toContain('Mag mijn huisbaas de huur zo verhogen?');
    expect(mail.headers['idempotency-key']).toBe(`booking-${res.body.id}`);
  });

  it('still stores the request when Resend fails, and logs instead of crashing', async () => {
    fetchMock.mockResolvedValue(new Response('{"message":"invalid from"}', { status: 422 }));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const booking = await db.booking.create({
      data: { userId: 'u', professionalId: 'jurist_hasan', option: '30min', name: 'A', email: 'a@b.nl', question: 'q' },
    });
    expect(await notifyBookingCreated(booking)).toBe(false);
    expect(errorSpy.mock.calls[0][1]).toContain('resend_422');
    errorSpy.mockRestore();
  });

  it('sends nothing when Resend is not configured', async () => {
    env.resendApiKey = '';
    const res = await supertest(app).post('/bookings').send({
      userId: 'user_1',
      professionalId: 'jurist_hasan',
      option: '30min',
      name: 'Test',
      email: 'test@voorbeeld.nl',
      question: 'Vraag',
    });
    expect(res.status).toBe(201);
    await new Promise((r) => setTimeout(r, 50));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
