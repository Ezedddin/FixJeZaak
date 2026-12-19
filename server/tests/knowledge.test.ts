import { describe, expect, it } from 'vitest';
import {
  findUnsupportedCitations,
  formatSourcesForPrompt,
  legalSourcesForCase,
  topicsForCase,
  type KnowledgeEntry,
} from '../src/knowledge/index.js';

type Fact = { value: string; source: 'document'; needsConfirmation: false };
const fact = (value: string): Fact => ({ value, source: 'document', needsConfirmation: false });

function entry(partial: Partial<KnowledgeEntry> & Pick<KnowledgeEntry, 'id' | 'topics'>): KnowledgeEntry {
  return {
    kind: 'wetsartikel',
    title: partial.id,
    text: 'tekst',
    explanation: 'uitleg',
    sourceUrl: 'https://wetten.overheid.nl/',
    sourceName: 'wetten.overheid.nl',
    retrievedAt: '2026-12-19',
    verifiedBy: null,
    ...partial,
  };
}

const ENTRIES: KnowledgeEntry[] = [
  entry({ id: 'awb-6-5', topics: ['algemeen'], lawShort: 'Awb', article: '6:5' }),
  entry({ id: 'awb-7-2', topics: ['bezwaar'], lawShort: 'Awb', article: '7:2' }),
  entry({ id: 'wahv-6', topics: ['verkeersboete'], lawShort: 'Wahv', article: '6' }),
  entry({ id: 'gemw-234', topics: ['parkeerbelasting'], lawShort: 'Gemeentewet', article: '234' }),
  entry({ id: 'woz-17', topics: ['woz'], lawShort: 'Wet WOZ', article: '17' }),
  entry({ id: 'proc-cjib', topics: ['verkeersboete'], kind: 'procedure' }),
];

describe('topicsForCase', () => {
  it('recognises a CJIB speeding fine', () => {
    // Administratief beroep, so without the Awb bezwaar-only articles.
    expect(topicsForCase('boete', { authority: fact('CJIB'), offence: fact('snelheidsovertreding') })).toEqual([
      'algemeen',
      'verkeersboete',
    ]);
  });

  it('recognises parking tax, not a traffic fine', () => {
    expect(topicsForCase('boete', { offence: fact('naheffingsaanslag parkeerbelasting') })).toEqual([
      'algemeen',
      'parkeerbelasting',
      'bezwaar',
    ]);
  });

  it('recognises a WOZ case only for the overheid case type', () => {
    const facts = { offence: fact('WOZ-beschikking') };
    expect(topicsForCase('overheid', facts)).toEqual(['algemeen', 'woz', 'bezwaar']);
    expect(topicsForCase('boete', facts)).toEqual(['algemeen', 'bezwaar']);
  });

  it('uses only the real knowledge base entries that exist', async () => {
    const { ALL_ENTRIES } = await import('../src/knowledge/sources/index.js');
    const ids = ALL_ENTRIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of ALL_ENTRIES) {
      if (e.kind === 'wetsartikel') expect(e.text.length).toBeGreaterThan(20);
    }
    const cjib = legalSourcesForCase('boete', { authority: fact('CJIB'), offence: fact('snelheidsovertreding') });
    expect(cjib.map((e) => e.id)).toContain('wahv-6');
    expect(cjib.map((e) => e.id)).not.toContain('awb-7-2');
  });

  it('has no topics for a case type without knowledge', () => {
    expect(topicsForCase('werk', { offence: fact('ontslag') })).toEqual([]);
  });
});

describe('legalSourcesForCase', () => {
  it('gives a traffic fine its own articles and procedure first, then the general ones, and nothing else', () => {
    const ids = legalSourcesForCase('boete', { authority: fact('CJIB') }, '', ENTRIES).map((e) => e.id);
    expect(ids).toEqual(['proc-cjib', 'wahv-6', 'awb-6-5']);
  });

  it('gives a WOZ case the WOZ article and not the traffic-fine ones', () => {
    const ids = legalSourcesForCase('overheid', { offence: fact('WOZ-beschikking') }, '', ENTRIES).map((e) => e.id);
    expect(ids).toEqual(['woz-17', 'awb-6-5', 'awb-7-2']);
  });

  it('labels articles in the prompt the way the letter should cite them', () => {
    const text = formatSourcesForPrompt([ENTRIES[0], ENTRIES[5]]);
    expect(text).toContain('[artikel 6:5 Awb]');
    expect(text).toContain('[procedure]');
  });
});

describe('findUnsupportedCitations', () => {
  it('flags articles the letter cites that it was not given', () => {
    const letter = 'Op grond van artikel 6:5 Awb en art. 3:46 Awb, en artikel 7 Wahv, verzoek ik...';
    expect(findUnsupportedCitations(letter, [ENTRIES[0]])).toEqual(['3:46', '7']);
  });

  it('is silent when every cited article was given', () => {
    expect(findUnsupportedCitations('Gelet op artikel 6:5 Awb', [ENTRIES[0]])).toEqual([]);
  });
});
