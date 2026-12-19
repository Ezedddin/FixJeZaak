import type { CaseFacts, KnowledgeResult } from '../types.js';
import { ALL_ENTRIES } from './sources/index.js';
import type { KnowledgeEntry, LegalTopic } from './types.js';

export type { KnowledgeEntry, LegalTopic } from './types.js';

/** Which topics can apply to each case type. A case type that is not here
 * has no knowledge yet, so the model gets no sources and may cite nothing. */
const CASE_TYPE_TOPICS: Record<string, LegalTopic[]> = {
  boete: ['algemeen', 'bezwaar', 'verkeersboete', 'parkeerbelasting'],
  overheid: ['algemeen', 'bezwaar', 'woz'],
};

const MAX_SOURCES_PER_CASE = 16;
const GENERAL_TOPICS: LegalTopic[] = ['algemeen', 'bezwaar'];

function entriesForCaseType(caseType: string, entries: KnowledgeEntry[] = ALL_ENTRIES): KnowledgeEntry[] {
  const allowed = CASE_TYPE_TOPICS[caseType] ?? [];
  return entries.filter((entry) => entry.topics.some((topic) => allowed.includes(topic)));
}

/** Topics that apply to this case, from its type and the words in its
 * facts and the user's story. */
export function topicsForCase(caseType: string, facts: CaseFacts, description = ''): LegalTopic[] {
  const allowed = CASE_TYPE_TOPICS[caseType] ?? [];
  const text = [facts.authority?.value, facts.offence?.value, description]
    .filter((v) => v !== undefined && v !== null)
    .join(' ')
    .toLowerCase();
  const topics: LegalTopic[] = ['algemeen'];
  if (/parkeer|naheffing/.test(text)) topics.push('parkeerbelasting');
  else if (/cjib|mulder|snelheid|geflitst|flits|door rood|rood licht|verkeer/.test(text)) topics.push('verkeersboete');
  if (/\bwoz\b|woz-|waarde van (mijn|de|het) (huis|woning|appartement)/.test(text)) topics.push('woz');
  // A Wet Mulder fine goes to administratief beroep, where the Awb
  // bezwaar articles do not apply.
  if (!topics.includes('verkeersboete')) topics.push('bezwaar');
  return topics.filter((topic) => allowed.includes(topic));
}

/**
 * The knowledge entries for one case: where and how to object, the
 * articles specific to this kind of case, then the general objection
 * articles. These are the only articles the letter may cite.
 */
export function legalSourcesForCase(
  caseType: string,
  facts: CaseFacts,
  description = '',
  entries: KnowledgeEntry[] = ALL_ENTRIES,
): KnowledgeEntry[] {
  const topics = topicsForCase(caseType, facts, description);
  const specific: LegalTopic[] = topics.filter((t) => !GENERAL_TOPICS.includes(t));
  const rank = (entry: KnowledgeEntry): number => {
    const isSpecific = entry.topics.some((t) => specific.includes(t));
    if (entry.kind === 'procedure') return isSpecific ? 0 : 2;
    return isSpecific ? 1 : 3;
  };
  return entriesForCaseType(caseType, entries)
    .filter((entry) => entry.topics.some((t) => topics.includes(t)))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, MAX_SOURCES_PER_CASE);
}

export function citationLabel(entry: Pick<KnowledgeEntry, 'lawShort' | 'article'>): string | null {
  return entry.lawShort && entry.article ? `artikel ${entry.article} ${entry.lawShort}` : null;
}

export function toKnowledgeResult(entry: KnowledgeEntry): KnowledgeResult {
  return {
    title: entry.title,
    snippet: entry.text,
    sourceUrl: entry.sourceUrl,
    sourceName: entry.sourceName,
    ...(entry.lawShort && entry.article ? { law: entry.lawShort, article: entry.article } : {}),
    verified: entry.verifiedBy !== null,
  };
}

/** The entries as text for a prompt: label, official text and when it helps. */
export function formatSourcesForPrompt(entries: KnowledgeEntry[]): string {
  return entries
    .map((entry) => {
      const label = citationLabel(entry);
      const head = label ? `[${label}] ${entry.title}` : `[procedure] ${entry.title}`;
      return `- ${head}\n  Tekst: ${entry.text}\n  Wanneer relevant: ${entry.explanation}\n  Bron: ${entry.sourceName}`;
    })
    .join('\n');
}

function scoreMatch(query: string, entry: KnowledgeEntry): number {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  if (words.length === 0) return 0;
  const haystack = [entry.title, entry.text, entry.explanation, entry.law, entry.lawShort, entry.article]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return words.filter((word) => haystack.includes(word)).length / words.length;
}

/**
 * Keyword lookup over the entries for this case type, for the chat
 * assistant's search_knowledge tool. Returns an empty array when nothing
 * matches well enough; callers must treat that as "no source found," never
 * fill the gap with invented text.
 */
export async function searchKnowledge(query: string, caseType: string): Promise<KnowledgeResult[]> {
  return entriesForCaseType(caseType)
    .map((entry) => ({ entry, score: scoreMatch(query, entry) }))
    .filter(({ score }) => score > 0.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ entry }) => toKnowledgeResult(entry));
}

const ARTICLE_REFERENCE = /\b(?:artikel(?:en)?|art\.)\s*(\d+[a-z]?(?::\d+[a-z]?)?)/gi;

/**
 * Article numbers the text mentions that are not among `entries`: the model
 * cited something it was not given. Shown to the jurist as a warning.
 */
export function findUnsupportedCitations(text: string, entries: KnowledgeEntry[]): string[] {
  const known = new Set(entries.map((e) => e.article?.toLowerCase()).filter(Boolean));
  const found = new Set<string>();
  for (const match of text.matchAll(ARTICLE_REFERENCE)) {
    const article = match[1].toLowerCase();
    if (!known.has(article)) found.add(match[1]);
  }
  return [...found];
}
