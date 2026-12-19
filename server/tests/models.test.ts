import { afterEach, describe, expect, it, vi } from 'vitest';
import supertest from 'supertest';
import { claudeJsonResponse, claudeTextResponse, createTestCase } from './helpers.js';

// No module mock here: these tests run the real callClaudeJSON and only
// replace the SDK call, to check which model each feature asks for.
const { anthropic, modelParams } = await import('../src/agent/claudeClient.js');
const { app } = await import('../src/app.js');
const { generateDocumentTool } = await import('../src/agent/tools/generateDocument.js');

const createSpy = vi.spyOn(anthropic.messages, 'create');

afterEach(() => {
  createSpy.mockReset();
});

function lastRequest() {
  return createSpy.mock.calls[createSpy.mock.calls.length - 1][0] as unknown as Record<string, unknown>;
}

describe('model tiers', () => {
  it('uses the quality model, with thinking headroom, for the objection letter', async () => {
    const kase = await createTestCase({
      facts: {
        authority: { value: 'CJIB', source: 'document', needsConfirmation: false },
        offence: { value: 'speeding', source: 'document', needsConfirmation: false },
        reference_number: { value: 'ABC123', source: 'document', needsConfirmation: false },
        fine_amount: { value: 240, source: 'document', needsConfirmation: false },
      },
    });
    createSpy.mockResolvedValueOnce(claudeJsonResponse({ paragraphs: ['Geachte heer/mevrouw,'] }) as never);

    await generateDocumentTool.handler({ caseId: kase.id, documentType: 'bezwaarschrift' }, { caseId: kase.id });

    const request = lastRequest();
    expect(request.model).toBe('claude-sonnet-5-5');
    expect(request.max_tokens).toBe(1200 + 8000);
    expect(request.thinking).toBeUndefined();
  });

  it('uses the fast model with thinking off for intake', async () => {
    createSpy.mockResolvedValueOnce(claudeJsonResponse({ category: 'boete', title: 'Flitsboete A2' }) as never);

    const res = await supertest(app).post('/intake/classify').send({ text: 'Ik ben geflitst op de A2' });

    expect(res.status).toBe(200);
    const request = lastRequest();
    expect(request.model).toBe('claude-haiku-5-5');
    expect(request.max_tokens).toBe(200);
    expect(request.thinking).toEqual({ type: 'disabled' });
  });

  it('uses the fast model for conversation practice', async () => {
    createSpy.mockResolvedValueOnce(claudeTextResponse('Goedemiddag, waar kan ik u mee helpen?') as never);

    const res = await supertest(app)
      .post('/tools/roleplay')
      .send({ situation: 'Mijn huurbaas weigert de borg terug te betalen.', counterpartyRole: 'verhuurder', messages: [] });

    expect(res.status).toBe(200);
    expect(lastRequest().model).toBe('claude-haiku-5-5');
  });

  it('caps the quality tier at the non-streaming limit', () => {
    expect(modelParams('quality', 15000).max_tokens).toBe(16000);
  });

  it('reports a cut-off answer instead of a JSON parse error', async () => {
    createSpy.mockResolvedValueOnce({
      ...claudeJsonResponse({}),
      content: [{ type: 'text', text: '{"paragraphs": ["Geachte', citations: [] }],
      stop_reason: 'max_tokens',
    } as never);
    const { callClaudeJSON } = await import('../src/agent/claudeClient.js');

    await expect(callClaudeJSON({ tier: 'quality', system: 'x', content: 'y' })).rejects.toThrow(
      'model_output_truncated',
    );
  });

  it('rejects a letter that does not match the schema', async () => {
    const kase = await createTestCase({
      facts: {
        authority: { value: 'CJIB', source: 'document', needsConfirmation: false },
        offence: { value: 'speeding', source: 'document', needsConfirmation: false },
        reference_number: { value: 'ABC123', source: 'document', needsConfirmation: false },
        fine_amount: { value: 240, source: 'document', needsConfirmation: false },
      },
    });
    createSpy.mockResolvedValueOnce(claudeJsonResponse({ paragraphs: [] }) as never);

    const result = (await generateDocumentTool.handler(
      { caseId: kase.id, documentType: 'bezwaarschrift' },
      { caseId: kase.id },
    )) as { generated: boolean; reason?: string };

    expect(result).toMatchObject({ generated: false, reason: 'generation_failed' });
  });

  it('warns the jurist about an article the letter cites that is not in the knowledge base', async () => {
    const kase = await createTestCase({
      facts: {
        authority: { value: 'CJIB', source: 'document', needsConfirmation: false },
        offence: { value: 'speeding', source: 'document', needsConfirmation: false },
        reference_number: { value: 'ABC123', source: 'document', needsConfirmation: false },
        fine_amount: { value: 240, source: 'document', needsConfirmation: false },
      },
    });
    createSpy.mockResolvedValueOnce(
      claudeJsonResponse({ paragraphs: ['Op grond van artikel 999 Verzonnen Wet is de boete onterecht.'] }) as never,
    );

    const result = (await generateDocumentTool.handler(
      { caseId: kase.id, documentType: 'bezwaarschrift' },
      { caseId: kase.id },
    )) as { generated: boolean; citationWarnings: string[] };

    expect(result.generated).toBe(true);
    expect(result.citationWarnings).toEqual(['999']);
  });

  it('builds the letter around the user\'s grounds stored by the analysis step', async () => {
    const kase = await createTestCase({
      facts: {
        authority: { value: 'CJIB', source: 'document', needsConfirmation: false },
        offence: { value: 'snelheidsovertreding', source: 'document', needsConfirmation: false },
        reference_number: { value: 'ABC123', source: 'document', needsConfirmation: false },
        fine_amount: { value: 104, source: 'document', needsConfirmation: false },
        allowed_speed: { value: 100, source: 'document', needsConfirmation: false },
      },
    });
    const story = 'De matrixborden gaven 120 aan omdat de spitsstrook open was.';
    createSpy.mockResolvedValueOnce(
      claudeJsonResponse({
        strength: 'redelijk',
        summary: 'x',
        inFavor: [],
        potentialIssues: [],
        counterArgument: 'x',
        advice: 'x',
      }) as never,
    );
    const analysis = await supertest(app).post(`/cases/${kase.id}/analysis`).send({ description: story, hasEvidence: true });
    expect(analysis.status).toBe(200);

    createSpy.mockResolvedValueOnce(claudeJsonResponse({ paragraphs: ['Geachte heer/mevrouw,'] }) as never);
    const objection = await supertest(app).post(`/cases/${kase.id}/objection`).send();
    expect(objection.body.generated).toBe(true);

    const request = lastRequest();
    const content = request.content ?? (request.messages as { content: string }[])[0].content;
    expect(String(content)).toContain(`Verweer van de gebruiker (de kern van de brief):\n${story}`);
    expect(String(content)).toContain('Heeft de gebruiker aanvullend bewijs: ja');
    expect(String(request.system)).toMatch(/Schrijf nooit iets dat de overtreding erkent/);
    // Facts carry Dutch labels that mark them as the authority's claim.
    expect(String(content)).toContain('Toegestane snelheid volgens de instantie (km/u): 100');
    expect(String(content)).not.toMatch(/^allowed_speed:/m);

    // The assessment prompt must not suggest a kind of evidence.
    const assessmentRequest = createSpy.mock.calls[0][0] as unknown as Record<string, unknown>;
    const assessmentContent = String((assessmentRequest.messages as { content: string }[])[0].content);
    expect(assessmentContent).not.toContain('betalingsbewijs');
    expect(assessmentContent).toContain('soort bewijs niet bekend');
  });
});

