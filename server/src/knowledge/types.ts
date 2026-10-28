import type { ArticleRef } from './laws/catalog.js';

/** Whether a jurist has checked an explanation against the law. Everything
 * starts as "concept"; only a jurist moves it to "goedgekeurd". */
export type Review = { status: 'concept' } | { status: 'goedgekeurd'; by: string; on: string };

/**
 * A plain-language explanation in the knowledge base. It must rest on the
 * official articles in `basis` (fetched verbatim from wetten.overheid.nl), and
 * may only cite articles listed there — a test enforces both. An explanation
 * without a statutory basis (e.g. how to reach the Huurcommissie) instead
 * names the official body it comes from in `source`, and cites no article.
 */
export interface KnowledgeEntry {
  title: string;
  snippet: string;
  basis: ArticleRef[];
  source?: { url: string; name: string };
  review: Review;
}

export const CONCEPT: Review = { status: 'concept' };
