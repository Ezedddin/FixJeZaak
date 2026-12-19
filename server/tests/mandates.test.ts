import supertest from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestCase } from './helpers.js';

process.env.ADMIN_TOKEN = 'test-admin-token';
const { env } = await import('../src/env.js');
env.adminToken = 'test-admin-token';
const { db } = await import('../src/db.js');
const { app } = await import('../src/app.js');
const { hashText } = await import('../src/mandate/template.js');

const DETAILS = {
  fullName: 'Jan de Vries',
  dateOfBirth: '1990-03-15',
  address: 'Kerkstraat 12',
  postcode: '1017gc',
  city: 'Amsterdam',
  authority: 'CJIB',
  subject: 'de verkeersboete',
  reference: '1234 5678 9012 3456',
};

function sign(caseId: string, overrides: Record<string, unknown> = {}) {
  return supertest(app)
    .post(`/cases/${caseId}/mandates`)
    .send({ ...DETAILS, userId: 'test-user', signatureName: 'jan de  vries', consent: true, ...overrides });
}

async function createApprovedAction(caseId: string) {
  return db.action.create({
    data: { caseId, type: 'prepare_objection', status: 'approved', payload: { paragraphs: ['Geachte heer/mevrouw,'] } },
  });
}

describe('mandates (machtigingen)', () => {
  let caseId: string;

  beforeAll(async () => {
    caseId = (await createTestCase()).id;
  });

  it('previews the exact text without storing anything', async () => {
    const res = await supertest(app).post(`/cases/${caseId}/mandates/preview`).send(DETAILS);
    expect(res.status).toBe(200);
    expect(res.body.text).toContain('Naam: Jan de Vries');
    expect(res.body.text).toContain('Geboortedatum: 15 maart 1990');
    expect(res.body.text).toContain('1017 GC Amsterdam');
    expect(res.body.text).toContain('bij CJIB tegen de verkeersboete met kenmerk 1234 5678 9012 3456');
    expect(res.body.text).toContain(`Dossiernummer FixJeZaak: ${caseId}`);
    expect(res.body.text).not.toContain('Elektronisch ondertekend');
    expect(await db.mandate.count({ where: { caseId } })).toBe(0);
  });

  it('rejects an invalid postcode, a future birth date and missing consent', async () => {
    expect((await sign(caseId, { postcode: '12345' })).status).toBe(400);
    expect((await sign(caseId, { dateOfBirth: '2999-01-01' })).status).toBe(400);
    expect((await sign(caseId, { dateOfBirth: '1990-02-31' })).status).toBe(400);
    expect((await sign(caseId, { consent: false })).status).toBe(400);
  });

  it('requires the typed signature to match the name, and the case owner', async () => {
    const mismatch = await sign(caseId, { signatureName: 'Piet Jansen' });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error).toBe('signature_mismatch');
    expect((await sign(caseId, { userId: 'someone-else' })).status).toBe(403);
  });

  it('signs: stores the server-rendered text with a matching hash and audit data', async () => {
    const res = await sign(caseId);
    expect(res.status).toBe(201);
    const { mandate } = res.body;
    expect(mandate.text).toContain('Elektronisch ondertekend door: jan de  vries');
    expect(mandate.verificationCode).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(mandate).not.toHaveProperty('signedIp');

    const stored = await db.mandate.findUniqueOrThrow({ where: { id: mandate.id } });
    expect(stored.textHash).toBe(hashText(stored.text));
    expect(stored.postcode).toBe('1017 GC');

    const active = await supertest(app).get(`/cases/${caseId}/mandates/active`);
    expect(active.body.mandate.id).toBe(mandate.id);
  });

  it('signing again replaces the earlier mandate instead of keeping two active', async () => {
    const second = await sign(caseId, { reference: '9999' });
    expect(second.status).toBe(201);
    const active = await db.mandate.findMany({ where: { caseId, revokedAt: null } });
    expect(active.map((m) => m.id)).toEqual([second.body.mandate.id]);
  });

  it('gives identical details in different cases a different verification code', async () => {
    const otherCase = await createTestCase();
    const a = await sign(caseId);
    const b = await sign(otherCase.id);
    expect(a.body.mandate.verificationCode).not.toBe(b.body.mandate.verificationCode);
  });

  it('only lets FixJeZaak file an approved letter when a mandate is active', async () => {
    const otherCase = await createTestCase();
    const action = await createApprovedAction(otherCase.id);
    const without = await supertest(app).post(`/cases/${otherCase.id}/actions/${action.id}/request-submission`);
    expect(without.status).toBe(409);
    expect(without.body.error).toBe('mandate_required');

    const signed = await sign(otherCase.id);
    const ok = await supertest(app).post(`/cases/${otherCase.id}/actions/${action.id}/request-submission`);
    expect(ok.status).toBe(200);
    expect(ok.body.action.status).toBe('submission_requested');
    expect(ok.body.action.payload.mandateId).toBe(signed.body.mandate.id);

    const queue = await supertest(app).get('/submission-requests').set('x-admin-token', 'test-admin-token');
    expect(queue.status).toBe(200);
    const entry = queue.body.find((r: { action: { id: string } }) => r.action.id === action.id);
    expect(entry.mandate.id).toBe(signed.body.mandate.id);
  });

  it('does not file a letter that is not approved yet', async () => {
    const draftCase = await createTestCase();
    await sign(draftCase.id);
    const action = await db.action.create({
      data: { caseId: draftCase.id, type: 'prepare_objection', status: 'pending_approval', payload: {} },
    });
    const res = await supertest(app).post(`/cases/${draftCase.id}/actions/${action.id}/request-submission`);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('action_not_approved');
  });

  it('revoking withdraws an unhandled filing request and keeps the record', async () => {
    const revokeCase = await createTestCase();
    const action = await createApprovedAction(revokeCase.id);
    const signed = await sign(revokeCase.id);
    await supertest(app).post(`/cases/${revokeCase.id}/actions/${action.id}/request-submission`);

    const res = await supertest(app).post(`/cases/${revokeCase.id}/mandates/${signed.body.mandate.id}/revoke`);
    expect(res.status).toBe(200);
    expect(res.body.mandate.revokedAt).toBeTruthy();
    expect((await db.action.findUniqueOrThrow({ where: { id: action.id } })).status).toBe('approved');
    expect((await supertest(app).get(`/cases/${revokeCase.id}/mandates/active`)).status).toBe(404);
    expect(await db.mandate.count({ where: { caseId: revokeCase.id } })).toBe(1);
  });

  it('keeps the audit lists behind the admin token', async () => {
    expect((await supertest(app).get('/mandates')).status).toBe(401);
    expect((await supertest(app).get('/submission-requests')).status).toBe(401);
    const res = await supertest(app).get('/mandates').set('x-admin-token', 'test-admin-token');
    expect(res.status).toBe(200);
    expect(res.body[0]).toHaveProperty('signedIp');
  });
});
