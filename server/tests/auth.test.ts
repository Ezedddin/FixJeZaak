import { beforeEach, describe, expect, it, vi } from 'vitest';
import supertest from 'supertest';
import { createTestCase, signedInAgent } from './helpers.js';

// Google's token check is the one external call here; everything after it
// (accounts, sessions, ownership) runs for real against the test database.
vi.mock('../src/auth/google.js', () => ({ verifyGoogleIdToken: vi.fn() }));
process.env.GOOGLE_CLIENT_IDS = 'test-web-client.apps.googleusercontent.com';

const { verifyGoogleIdToken } = await import('../src/auth/google.js');
const { app } = await import('../src/app.js');
const { db } = await import('../src/db.js');

const verifyMock = verifyGoogleIdToken as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  verifyMock.mockReset();
});

describe('signing in with Google', () => {
  it('creates an account on the first sign-in and reuses it after that', async () => {
    verifyMock.mockResolvedValue({ sub: 'g-123', email: 'sanne@voorbeeld.nl', name: 'Sanne' });

    const first = await supertest(app).post('/auth/google').send({ idToken: 'valid' });
    expect(first.status).toBe(200);
    expect(first.body.token).toBeTruthy();
    expect(first.body.user).toMatchObject({ email: 'sanne@voorbeeld.nl', name: 'Sanne' });

    const second = await supertest(app).post('/auth/google').send({ idToken: 'valid' });
    expect(second.body.user.id).toBe(first.body.user.id);
    expect(second.body.token).not.toBe(first.body.token);

    const me = await supertest(app).get('/auth/me').set('Authorization', `Bearer ${first.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(first.body.user.id);
  });

  it('refuses a token Google does not vouch for', async () => {
    verifyMock.mockResolvedValue(null);
    const res = await supertest(app).post('/auth/google').send({ idToken: 'forged' });
    expect(res.status).toBe(401);
    expect(res.body.token).toBeUndefined();
  });

  it('stores only a hash of the session token', async () => {
    verifyMock.mockResolvedValue({ sub: 'g-hash', email: 'hash@voorbeeld.nl', name: 'Hash' });
    const res = await supertest(app).post('/auth/google').send({ idToken: 'valid' });
    const stored = await db.session.findFirst({ where: { userId: res.body.user.id } });
    expect(stored?.tokenHash).toBeTruthy();
    expect(stored?.tokenHash).not.toBe(res.body.token);
  });

  it('ends the session on logout', async () => {
    verifyMock.mockResolvedValue({ sub: 'g-logout', email: 'uit@voorbeeld.nl', name: 'Uit' });
    const { body } = await supertest(app).post('/auth/google').send({ idToken: 'valid' });
    const auth = { Authorization: `Bearer ${body.token}` };

    expect((await supertest(app).post('/auth/logout').set(auth)).status).toBe(204);
    expect((await supertest(app).get('/auth/me').set(auth)).status).toBe(401);
  });
});

describe('protected endpoints', () => {
  it('rejects requests without a session, or with an unknown or expired one', async () => {
    expect((await supertest(app).get('/cases')).status).toBe(401);
    expect((await supertest(app).post('/intake/classify').send({ text: 'x' })).status).toBe(401);
    expect((await supertest(app).post('/tools/conversation-prep').send({})).status).toBe(401);
    expect((await supertest(app).get('/cases').set('Authorization', 'Bearer verzonnen')).status).toBe(401);

    const api = await signedInAgent(app, 'expired-user');
    await db.session.updateMany({ where: { userId: 'expired-user' }, data: { expiresAt: new Date(0) } });
    expect((await api.get('/cases')).status).toBe(401);
  });

  it('keeps the public endpoints public', async () => {
    expect((await supertest(app).get('/health')).status).toBe(200);
    expect((await supertest(app).get('/professionals')).status).toBe(200);
    expect((await supertest(app).get('/case-types/boete')).status).toBe(200);
  });

  it('takes the case owner from the session, not from the request body', async () => {
    const api = await signedInAgent(app, 'owner-a');
    const res = await api.post('/cases').send({ userId: 'someone-else', caseType: 'boete' });
    expect(res.status).toBe(201);
    expect(res.body.userId).toBe('owner-a');
  });

  it("hides another user's cases completely", async () => {
    const kase = await createTestCase(); // owned by test-user
    const intruder = await signedInAgent(app, 'intruder');

    expect((await intruder.get(`/cases/${kase.id}`)).status).toBe(404);
    expect((await intruder.get(`/cases/${kase.id}/messages`)).status).toBe(404);
    expect((await intruder.post(`/cases/${kase.id}/letter`)).status).toBe(404);
    expect((await intruder.post(`/cases/${kase.id}/facts/confirm`).send({ facts: { a: 'b' } })).status).toBe(404);
    expect((await intruder.post(`/cases/${kase.id}/actions/x/approve`)).status).toBe(404);

    const upload = await intruder
      .post(`/cases/${kase.id}/documents`)
      .attach('file', Buffer.from('bytes'), { filename: 'boete.jpg', contentType: 'image/jpeg' });
    expect(upload.status).toBe(404);
    expect(await db.document.count({ where: { caseId: kase.id } })).toBe(0);

    const list = await intruder.get('/cases');
    expect(list.body.map((c: { id: string }) => c.id)).not.toContain(kase.id);

    const owner = await signedInAgent(app);
    expect((await owner.get(`/cases/${kase.id}`)).status).toBe(200);
  });

  it('records bookings under the signed-in user', async () => {
    const api = await signedInAgent(app, 'booker');
    const res = await api.post('/bookings').send({
      userId: 'someone-else',
      professionalId: 'jurist_hasan',
      option: '15min',
      name: 'Booker',
      email: 'booker@voorbeeld.nl',
      question: 'Vraag',
    });
    expect(res.status).toBe(201);
    expect((await db.booking.findUnique({ where: { id: res.body.id } }))?.userId).toBe('booker');
    expect((await supertest(app).post('/bookings').send({})).status).toBe(401);
  });
});

describe('deleting an account', () => {
  it('removes the user, their cases, bookings and sessions', async () => {
    const api = await signedInAgent(app, 'leaving-user');
    const created = await api.post('/cases').send({ caseType: 'boete' });
    await api.post('/bookings').send({
      professionalId: 'jurist_ezeddin',
      option: '30min',
      name: 'Weg',
      email: 'weg@voorbeeld.nl',
      question: 'Vraag',
    });

    expect((await api.delete('/auth/me')).status).toBe(204);

    expect(await db.user.findUnique({ where: { id: 'leaving-user' } })).toBeNull();
    expect(await db.case.findUnique({ where: { id: created.body.id } })).toBeNull();
    expect(await db.booking.count({ where: { userId: 'leaving-user' } })).toBe(0);
    expect(await db.session.count({ where: { userId: 'leaving-user' } })).toBe(0);
    expect((await api.get('/cases')).status).toBe(401);
  });
});
