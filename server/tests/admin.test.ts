import supertest from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestCase } from './helpers.js';

const { env } = await import('../src/env.js');
env.adminToken = 'test-admin-token';
const { db } = await import('../src/db.js');
const { app } = await import('../src/app.js');

const ADMIN = { 'x-admin-token': 'test-admin-token' };

async function openFilingRequest() {
  const legalCase = await createTestCase();
  const action = await db.action.create({
    data: { caseId: legalCase.id, type: 'prepare_objection', status: 'approved', payload: { recipient: 'CJIB', paragraphs: ['Geachte heer/mevrouw,'] } },
  });
  const signed = await supertest(app).post(`/cases/${legalCase.id}/mandates`).send({
    userId: 'test-user', fullName: 'Jan de Vries', address: 'Kerkstraat 12', postcode: '1017 GC', city: 'Amsterdam',
    authority: 'CJIB', subject: 'de verkeersboete', signatureName: 'Jan de Vries', consent: true,
  });
  await supertest(app).post(`/cases/${legalCase.id}/actions/${action.id}/request-submission`);
  return { legalCase, action, mandate: signed.body.mandate };
}

describe('juristen website (/admin)', () => {
  beforeAll(() => {
    env.adminToken = 'test-admin-token';
  });

  it('serves the page with a strict CSP and no data in it', async () => {
    const res = await supertest(app).get('/admin');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    const csp = res.headers['content-security-policy'];
    const nonce = /script-src 'nonce-([^']+)'/.exec(csp)?.[1];
    expect(nonce).toBeTruthy();
    expect(res.text).toContain(`<script nonce="${nonce}">`);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.text).not.toContain('test-admin-token');
    // A new nonce every time.
    const again = await supertest(app).get('/admin');
    expect(again.headers['content-security-policy']).not.toBe(csp);
  });

  it('keeps every API call behind the admin token', async () => {
    for (const path of ['/admin/api/me', '/admin/api/submissions', '/admin/api/bookings']) {
      expect((await supertest(app).get(path)).status).toBe(401);
      expect((await supertest(app).get(path).set('x-admin-token', 'wrong')).status).toBe(401);
    }
    expect((await supertest(app).post('/admin/api/submissions/x/submitted').send({ juristId: 'jurist_hasan' })).status).toBe(401);
    const me = await supertest(app).get('/admin/api/me').set(ADMIN);
    expect(me.body.juristen.map((j: { name: string }) => j.name)).toEqual(['Hasan', 'Ezeddin']);
  });

  it('is fully disabled when no ADMIN_TOKEN is configured', async () => {
    env.adminToken = '';
    expect((await supertest(app).get('/admin/api/me').set('x-admin-token', '')).status).toBe(401);
    env.adminToken = 'test-admin-token';
  });

  it('lists open filing requests with the letter and the mandate', async () => {
    const { action, mandate } = await openFilingRequest();
    const res = await supertest(app).get('/admin/api/submissions').set(ADMIN);
    const item = res.body.find((i: { actionId: string }) => i.actionId === action.id);
    expect(item.status).toBe('submission_requested');
    expect(item.paragraphs).toEqual(['Geachte heer/mevrouw,']);
    expect(item.mandate.verificationCode).toBe(mandate.verificationCode);
    expect(item.mandate.city).toBe('Amsterdam');
    expect(item.mandate).not.toHaveProperty('signedIp');
  });

  it('marks a request as submitted, records the jurist and note, and moves it to done', async () => {
    const { legalCase, action } = await openFilingRequest();
    const res = await supertest(app)
      .post(`/admin/api/submissions/${action.id}/submitted`)
      .set(ADMIN)
      .send({ juristId: 'jurist_hasan', note: 'Ingediend via het CJIB-formulier.' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('submitted');
    expect(res.body.submittedBy).toEqual({ id: 'jurist_hasan', name: 'Hasan' });

    // What the app polls (public action endpoint) now shows it.
    const polled = await supertest(app).get(`/cases/${legalCase.id}/actions/${action.id}`);
    expect(polled.body.status).toBe('submitted');
    expect(polled.body.payload.juristNote).toBe('Ingediend via het CJIB-formulier.');
    expect(polled.body.payload.submittedAt).toBeTruthy();

    const open = await supertest(app).get('/admin/api/submissions').set(ADMIN);
    expect(open.body.some((i: { actionId: string }) => i.actionId === action.id)).toBe(false);
    const done = await supertest(app).get('/admin/api/submissions?state=done').set(ADMIN);
    const item = done.body.find((i: { actionId: string }) => i.actionId === action.id);
    expect(item.mandate).not.toBeNull();

    // Marking twice is refused.
    const twice = await supertest(app).post(`/admin/api/submissions/${action.id}/submitted`).set(ADMIN).send({ juristId: 'jurist_hasan' });
    expect(twice.status).toBe(409);
  });

  it('refuses an unknown jurist', async () => {
    const { action } = await openFilingRequest();
    const res = await supertest(app).post(`/admin/api/submissions/${action.id}/submitted`).set(ADMIN).send({ juristId: 'jurist_x' });
    expect(res.status).toBe(400);
  });

  it('refuses to mark as submitted once the user revoked the mandate', async () => {
    const { legalCase, action, mandate } = await openFilingRequest();
    // Simulate the race: request still open, but the mandate is revoked.
    await db.mandate.update({ where: { id: mandate.id }, data: { revokedAt: new Date() } });
    const res = await supertest(app).post(`/admin/api/submissions/${action.id}/submitted`).set(ADMIN).send({ juristId: 'jurist_ezeddin' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('mandate_revoked');
    expect((await db.action.findUniqueOrThrow({ where: { id: action.id } })).status).toBe('submission_requested');
    expect(legalCase).toBeTruthy();
  });

  it('lists bookings and updates their status', async () => {
    const booking = await db.booking.create({
      data: { userId: 'u', professionalId: 'jurist_hasan', option: '15min', name: 'Sara', email: 's@x.nl', question: 'Huur' },
    });
    const list = await supertest(app).get('/admin/api/bookings').set(ADMIN);
    expect(list.body.some((b: { id: string }) => b.id === booking.id)).toBe(true);

    const res = await supertest(app).post(`/admin/api/bookings/${booking.id}/status`).set(ADMIN).send({ status: 'contacted' });
    expect(res.body.status).toBe('contacted');
    expect((await supertest(app).post(`/admin/api/bookings/${booking.id}/status`).set(ADMIN).send({ status: 'weg' })).status).toBe(400);
    expect((await supertest(app).post('/admin/api/bookings/nope/status').set(ADMIN).send({ status: 'done' })).status).toBe(404);
  });
});
