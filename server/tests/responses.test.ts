import fs from 'node:fs';
import supertest from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestCase } from './helpers.js';

const { env } = await import('../src/env.js');
env.adminToken = 'test-admin-token';
const { db } = await import('../src/db.js');
const { app } = await import('../src/app.js');

const ADMIN = { 'x-admin-token': 'test-admin-token' };
const PDF = Buffer.from('%PDF-1.4\n% test letter\n');

async function submittedObjection() {
  env.adminToken = 'test-admin-token';
  const legalCase = await createTestCase();
  const action = await db.action.create({
    data: { caseId: legalCase.id, type: 'prepare_objection', status: 'submitted', payload: { recipient: 'CJIB', paragraphs: ['x'] } },
  });
  return { legalCase, action };
}

function addResponse(actionId: string, fields: Record<string, string>, file?: { buffer: Buffer; name: string; type: string }) {
  let req = supertest(app).post(`/admin/api/submissions/${actionId}/responses`).set(ADMIN);
  for (const [key, value] of Object.entries({ juristId: 'jurist_hasan', receivedAt: '2026-12-18', ...fields })) {
    req = req.field(key, value);
  }
  if (file) req = req.attach('file', file.buffer, { filename: file.name, contentType: file.type });
  return req;
}

describe('responses from the authority', () => {
  it('needs the admin token to add one', async () => {
    const { action } = await submittedObjection();
    const res = await supertest(app).post(`/admin/api/submissions/${action.id}/responses`).field('kind', 'uitstel');
    expect(res.status).toBe(401);
  });

  it('records a receipt confirmation, which the app can list', async () => {
    const { legalCase, action } = await submittedObjection();
    const res = await addResponse(action.id, {
      kind: 'ontvangstbevestiging',
      summary: 'Het CJIB heeft je bezwaar ontvangen en gaat het behandelen.',
    });
    expect(res.status).toBe(201);
    expect(res.body.outcome).toBeNull();
    expect(res.body.juristName).toBe('Hasan');

    const list = await supertest(app).get(`/cases/${legalCase.id}/responses`);
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].kind).toBe('ontvangstbevestiging');
    expect(list.body[0]).not.toHaveProperty('storagePath');
    expect(list.body[0].file).toBeNull();
  });

  it('records a decision with next steps, amount saved and the scanned letter', async () => {
    const { legalCase, action } = await submittedObjection();
    const res = await addResponse(
      action.id,
      {
        kind: 'beslissing',
        outcome: 'gegrond',
        summary: 'Je bezwaar is gegrond verklaard. De boete is vernietigd.',
        nextSteps: '- Je hoeft niets te betalen\n• Een eventuele betaling krijg je terug\n\n',
        amountSaved: '104,00',
      },
      { buffer: PDF, name: 'beslissing CJIB.pdf', type: 'application/pdf' },
    );
    expect(res.status).toBe(201);
    expect(res.body.nextSteps).toEqual(['Je hoeft niets te betalen', 'Een eventuele betaling krijg je terug']);
    expect(res.body.amountSaved).toBe(104);
    expect(res.body.file).toEqual({ name: 'beslissing CJIB.pdf', mimeType: 'application/pdf' });

    const file = await supertest(app).get(`/cases/${legalCase.id}/responses/${res.body.id}/file`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(file.body).toString()).toContain('%PDF');
    expect((await db.case.findUniqueOrThrow({ where: { id: legalCase.id } })).status).toBe('closed');

    // The file is only reachable through its own case.
    const other = await createTestCase();
    expect((await supertest(app).get(`/cases/${other.id}/responses/${res.body.id}/file`)).status).toBe(404);

    const stored = await db.authorityResponse.findUniqueOrThrow({ where: { id: res.body.id } });
    fs.unlinkSync(stored.storagePath!);
  });

  it('does not store an amount saved for a rejected objection', async () => {
    const { action } = await submittedObjection();
    const res = await addResponse(action.id, {
      kind: 'beslissing',
      outcome: 'ongegrond',
      summary: 'Het CJIB vindt je bezwaar ongegrond.',
      amountSaved: '50',
    });
    expect(res.status).toBe(201);
    expect(res.body.amountSaved).toBeNull();
  });

  it('requires an outcome for a decision, and only for a decision', async () => {
    const { action } = await submittedObjection();
    expect((await addResponse(action.id, { kind: 'beslissing', summary: 'Een beslissing zonder uitkomst.' })).status).toBe(400);
    expect((await addResponse(action.id, { kind: 'uitstel', outcome: 'gegrond', summary: 'Uitstel met uitkomst.' })).status).toBe(400);
    expect((await addResponse(action.id, { kind: 'onbekend', summary: 'Onbekend soort reactie.' })).status).toBe(400);
    expect((await addResponse(action.id, { kind: 'uitstel', summary: 'Datum in de toekomst.', receivedAt: '2999-01-01' })).status).toBe(400);
  });

  it('rejects other file types and removes the upload', async () => {
    const { action } = await submittedObjection();
    const before = fs.readdirSync('uploads').length;
    const res = await addResponse(
      action.id,
      { kind: 'uitstel', summary: 'Het CJIB neemt zes weken extra tijd.' },
      { buffer: Buffer.from('<html>'), name: 'brief.html', type: 'text/html' },
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('unsupported_file_type');
    // A valid file with invalid fields is not kept either.
    const invalid = await addResponse(action.id, { kind: 'beslissing', summary: 'x' }, { buffer: PDF, name: 'a.pdf', type: 'application/pdf' });
    expect(invalid.status).toBe(400);
    expect(fs.readdirSync('uploads').length).toBe(before);
  });

  it('only accepts responses for an objection that was actually filed', async () => {
    const legalCase = await createTestCase();
    const action = await db.action.create({ data: { caseId: legalCase.id, type: 'prepare_objection', status: 'submission_requested', payload: {} } });
    const res = await addResponse(action.id, { kind: 'uitstel', summary: 'Nog niet ingediend.' });
    expect(res.status).toBe(409);
    expect((await addResponse('nope', { kind: 'uitstel', summary: 'Bestaat niet.' })).status).toBe(404);
  });

  it('shows the responses on the handled objections in the juristen website', async () => {
    const { action } = await submittedObjection();
    await addResponse(action.id, { kind: 'verzoek_om_informatie', summary: 'Het CJIB wil een kopie van je kenteken.' });
    const done = await supertest(app).get('/admin/api/submissions?state=done').set(ADMIN);
    const item = done.body.find((i: { actionId: string }) => i.actionId === action.id);
    expect(item.responses.map((r: { kind: string }) => r.kind)).toEqual(['verzoek_om_informatie']);
  });
});
