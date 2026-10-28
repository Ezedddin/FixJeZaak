import type { KnowledgeResult } from '../types.js';
import { LAWS, parseArticleRef, type ArticleRef } from './laws/catalog.js';
import lawsFile from './laws/data.json' with { type: 'json' };
import type { LawArticle, LawsFile } from './laws/types.js';
import { ARBEID_KNOWLEDGE } from './sources/arbeid.js';
import { AWB_KNOWLEDGE } from './sources/awb.js';
import { CJIB_KNOWLEDGE } from './sources/cjib.js';
import { CONSUMENT_KNOWLEDGE } from './sources/consument.js';
import { HUUR_KNOWLEDGE } from './sources/huur.js';
import { INCASSO_KNOWLEDGE } from './sources/incasso.js';
import type { KnowledgeEntry } from './types.js';

/** Registry of knowledge per case type. "anders" has no entries on purpose:
 * for an unknown kind of dispute we'd rather cite nothing than something
 * that may not apply. */
export const KNOWLEDGE_BY_CASE_TYPE: Record<string, KnowledgeEntry[]> = {
  boete: CJIB_KNOWLEDGE,
  overheid: AWB_KNOWLEDGE,
  werk: ARBEID_KNOWLEDGE,
  wonen: HUUR_KNOWLEDGE,
  aankopen: CONSUMENT_KNOWLEDGE,
  geld: INCASSO_KNOWLEDGE,
};

const LAWS_DATA = lawsFile as LawsFile;

/** The official text of an article, as synced from wetten.overheid.nl.
 * Throws for an article that isn't in the synced data — the knowledge base
 * must never point at a text we don't have. */
export function lawArticle(ref: ArticleRef): LawArticle {
  const { law, nr } = parseArticleRef(ref);
  const article = LAWS_DATA.laws[law]?.articles[nr];
  if (!article) throw new Error(`Article ${ref} is not in laws/data.json — add it to the catalog and run laws:sync`);
  return article;
}

function toResult(entry: KnowledgeEntry): KnowledgeResult {
  const articles = entry.basis.map(lawArticle);
  const law = entry.basis[0] && LAWS[parseArticleRef(entry.basis[0]).law];
  return {
    title: entry.title,
    snippet: entry.snippet,
    sourceUrl: articles[0]?.url ?? entry.source!.url,
    sourceName: law ? `${law.title} (wetten.overheid.nl)` : entry.source!.name,
    articles,
    review: entry.review,
  };
}

const RESULTS_BY_CASE_TYPE: Record<string, KnowledgeResult[]> = Object.fromEntries(
  Object.entries(KNOWLEDGE_BY_CASE_TYPE).map(([caseType, entries]) => [caseType, entries.map(toResult)]),
);

function scoreMatch(query: string, entry: KnowledgeResult): number {
  const q = query.toLowerCase();
  const haystack = `${entry.title} ${entry.snippet}`.toLowerCase();
  const words = q.split(/\s+/).filter((w) => w.length > 3);
  if (words.length === 0) return 0;
  const hits = words.filter((word) => haystack.includes(word)).length;
  return hits / words.length;
}

/**
 * Keyword-overlap lookup within a case type's knowledge. Returns an empty
 * array when nothing matches well enough; callers must treat that as "no
 * source found," never fill the gap with invented text.
 */
export async function searchKnowledge(query: string, caseType: string): Promise<KnowledgeResult[]> {
  const entries = RESULTS_BY_CASE_TYPE[caseType] ?? [];
  return entries
    .map((entry) => ({ entry, score: scoreMatch(query, entry) }))
    .filter(({ score }) => score > 0.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ entry }) => entry);
}

/** All knowledge for a case type. The per-type sets are small, so analysis
 * and letter drafting get the whole set as grounding instead of a keyword
 * guess. */
export function knowledgeFor(caseType: string): KnowledgeResult[] {
  return RESULTS_BY_CASE_TYPE[caseType] ?? [];
}

/** The articles a text about this case type may cite: exactly those its
 * explanations rest on. */
export function citableArticles(caseType: string): Set<ArticleRef> {
  return new Set((KNOWLEDGE_BY_CASE_TYPE[caseType] ?? []).flatMap((entry) => entry.basis));
}

/** Knowledge as the model sees it: each explanation followed by the
 * verbatim article texts it rests on. */
export function knowledgeForPrompt(results: KnowledgeResult[]): string {
  return results
    .map((r) => {
      const texts = r.articles.map((a) => `  Wettekst art. ${a.citation}:\n  ${a.text.replace(/\n/g, '\n  ')}`);
      return [`- ${r.title}: ${r.snippet} (${r.sourceName})`, ...texts].join('\n');
    })
    .join('\n');
}
