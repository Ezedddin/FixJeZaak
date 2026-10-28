import { beforeEach, describe, expect, it, vi } from 'vitest';
import { claudeJsonResponse, createTestCase } from './helpers.js';

vi.mock('../src/agent/claudeClient.js', async (importOriginal) => {
  // Same pattern as the other agent tests: callClaudeJSON is rebuilt on the
  // mocked `anthropic` so the real parsing path runs.
  const actual = await importOriginal<typeof import('../src/agent/claudeClient.js')>();
  const anthropic = { messages: { create: vi.fn() } };
  const callClaudeJSON = async (params: { system: string; content: unknown; maxTokens?: number }) => {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-5',
      max_tokens: params.maxTokens ?? 800,
      system: params.system,
      messages: [{ role: 'user', content: params.content }],
    });
    const textBlock = (response.content as Array<{ type: string; text?: string }>).find((b) => b.type === 'text');
    if (!textBlock?.text) throw new Error('no_model_text_response');
    return JSON.parse(textBlock.text);
  };
  return { ...actual, anthropic, callClaudeJSON };
});

const { anthropic } = await import('../src/agent/claudeClient.js');
const { generateDocumentTool } = await import('../src/agent/tools/generateDocument.js');
const { KNOWLEDGE_BY_CASE_TYPE, citableArticles, knowledgeFor, lawArticle } = await import('../src/knowledge/index.js');
const { findCitations, unsupportedCitations } = await import('../src/knowledge/citations.js');
const { LAWS } = await import('../src/knowledge/laws/catalog.js');
const lawsFile = (await import('../src/knowledge/laws/data.json', { with: { type: 'json' } })).default;

const createMock = anthropic.messages.create as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  createMock.mockReset();
});

const entries = Object.entries(KNOWLEDGE_BY_CASE_TYPE).flatMap(([caseType, list]) =>
  list.map((entry) => ({ caseType, entry })),
);

describe('the official law texts', () => {
  it('has a verbatim text and a wetten.overheid.nl link for every article in the catalog', () => {
    for (const [key, law] of Object.entries(LAWS)) {
      const synced = lawsFile.laws[key as keyof typeof lawsFile.laws];
      expect(synced?.bwbId, key).toBe(law.bwbId);
      expect(Object.keys(synced.articles).sort()).toEqual([...law.articles].sort());
      for (const article of Object.values(synced.articles)) {
        expect(article.text.length, article.citation).toBeGreaterThan(20);
        expect(article.url).toMatch(/^https:\/\/wetten\.overheid\.nl\//);
      }
    }
  });

  it('only syncs articles that some explanation actually rests on', () => {
    const used = new Set(entries.flatMap(({ entry }) => entry.basis));
    for (const [key, law] of Object.entries(LAWS)) {
      for (const nr of law.articles) expect(used.has(`${key}:${nr}` as never), `${key}:${nr}`).toBe(true);
    }
  });
});

describe('the explanations', () => {
  it.each(entries.map(({ caseType, entry }) => [`${caseType} — ${entry.title}`, entry]))(
    '%s rests on official articles and cites only those',
    (_name, entry) => {
      for (const ref of entry.basis) expect(() => lawArticle(ref)).not.toThrow();
      expect(unsupportedCitations(entry.snippet, new Set(entry.basis))).toEqual([]);

      const cited = new Set(findCitations(entry.snippet).map((c) => c.ref));
      for (const ref of entry.basis) expect(cited.has(ref), `${ref} is in the basis but not cited`).toBe(true);

      if (entry.basis.length === 0) {
        expect(entry.source?.url).toMatch(/^https:\/\//);
        expect(findCitations(entry.snippet)).toEqual([]);
      }
    },
  );

  it('are not presented as checked until a jurist has approved them', () => {
    for (const { entry } of entries) {
      if (entry.review.status === 'goedgekeurd') {
        expect(entry.review.by).toBeTruthy();
        expect(entry.review.on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
    const result = knowledgeFor('werk')[0];
    expect(result.review).toEqual(entries.find(({ entry }) => entry.title === result.title)!.entry.review);
    expect(result.articles[0].text).toContain('opzeggen');
  });
});

describe('finding citations in text', () => {
  const werk = citableArticles('werk');

  it.each([
    ['artikel 7:670b BW', ['BW7:670b']],
    ['de artikelen 7:21 en 7:22 BW', ['BW7:21', 'BW7:22']],
    ['art. 6:96 lid 6 BW', ['BW6:96']],
    ['artikel 670b van Boek 7 van het Burgerlijk Wetboek', ['BW7:670b']],
    ['artikel 6:7 Awb', ['AWB:6:7']],
    ['artikel 6 van de Wet administratiefrechtelijke handhaving verkeersvoorschriften', ['WAHV:6']],
    ['art. 2 Besluit vergoeding voor buitengerechtelijke incassokosten', ['BIK:2']],
  ])('reads "%s"', (text, refs) => {
    expect(findCitations(text).map((c) => c.ref)).toEqual(refs);
  });

  it('ignores clauses of a contract', () => {
    expect(findCitations('zoals bepaald in artikel 5 van de huurovereenkomst')).toEqual([]);
  });

  it('flags articles that were not given, and statutes it does not know', () => {
    expect(unsupportedCitations('Op grond van artikel 7:681 BW is het ontslag vernietigbaar.', werk)).toEqual([
      'artikel 7:681 BW',
    ]);
    expect(unsupportedCitations('Ingevolge artikel 22 van de Huisvestingswet 2014.', werk)).toEqual([
      'artikel 22 van de Huisvestingswet 2014',
    ]);
    expect(unsupportedCitations('Op grond van artikel 7:670b BW en artikel 7:670b.', werk)).toEqual([]);
  });
});

describe('letters only cite articles whose text they were given', () => {
  const fact = (value: string) => ({ value, source: 'user_provided' as const, needsConfirmation: false });
  const werkCase = () =>
    createTestCase({ caseType: 'werk', facts: { employer: fact('Bakkerij de Korst'), issue: fact('Ontslag zonder UWV') } });

  it('gives the model the verbatim article texts', async () => {
    const kase = await werkCase();
    createMock.mockResolvedValueOnce(claudeJsonResponse({ paragraphs: ['Op grond van artikel 7:671 BW ...'] }));

    const result = (await generateDocumentTool.handler({ caseId: kase.id }, { caseId: kase.id })) as { generated: boolean };

    expect(result.generated).toBe(true);
    const prompt = createMock.mock.calls[0][0] as { messages: Array<{ content: string }> };
    expect(prompt.messages[0].content).toContain('Wettekst art. 7:671 BW');
    expect(prompt.messages[0].content).toContain('niet rechtsgeldig opzeggen zonder schriftelijke instemming');
  });

  it('retries once when a draft cites an article it was not given, and keeps the corrected draft', async () => {
    const kase = await werkCase();
    createMock
      .mockResolvedValueOnce(claudeJsonResponse({ paragraphs: ['Het ontslag is vernietigbaar op grond van artikel 7:681 BW.'] }))
      .mockResolvedValueOnce(claudeJsonResponse({ paragraphs: ['Op grond van artikel 7:671 BW had u mijn instemming nodig.'] }));

    const result = (await generateDocumentTool.handler({ caseId: kase.id }, { caseId: kase.id })) as {
      generated: boolean;
      paragraphs: string[];
    };

    expect(result.generated).toBe(true);
    expect(result.paragraphs[0]).toContain('7:671 BW');
    const retry = createMock.mock.calls[1][0] as { messages: Array<{ content: string }> };
    expect(retry.messages[0].content).toContain('artikel 7:681 BW');
    expect(retry.messages[0].content).toContain('7:670b BW');
  });

  it('refuses the letter when the retry still cites an unknown article', async () => {
    const kase = await werkCase();
    const bad = claudeJsonResponse({ paragraphs: ['Op grond van artikel 7:681 BW eis ik herstel.'] });
    createMock.mockResolvedValueOnce(bad).mockResolvedValueOnce(bad);

    const result = await generateDocumentTool.handler({ caseId: kase.id }, { caseId: kase.id });

    expect(result).toEqual({ generated: false, reason: 'unsupported_citations', citations: ['artikel 7:681 BW'] });
  });
});
