/**
 * One entry in the legal knowledge base: a law article (official text) or a
 * procedural fact (where and how to object). The model may only cite what
 * is in here; generateDocument checks its letter against these entries.
 */
export type LegalTopic =
  | 'algemeen' // Awb rules for every decision and every bezwaar or beroep
  | 'bezwaar' // Awb rules for the bezwaar procedure only (not Wahv administratief beroep)
  | 'verkeersboete' // Wet Mulder fines via the CJIB
  | 'parkeerbelasting' // municipal parking tax / naheffingsaanslag
  | 'woz'; // WOZ value of a home

export interface KnowledgeEntry {
  id: string;
  kind: 'wetsartikel' | 'procedure';
  /** For a law article: full and short name of the law, and the article. */
  law?: string;
  lawShort?: string;
  article?: string;
  title: string;
  /** For a law article: the official text, copied verbatim. */
  text: string;
  /** Plain Dutch: when this helps the user's case. Written by us. */
  explanation: string;
  topics: LegalTopic[];
  sourceUrl: string;
  sourceName: string;
  /** Date the text was copied from the official source (YYYY-MM-DD), or
   * null for a paraphrase whose date is not known. */
  retrievedAt: string | null;
  /** Name of the jurist who checked the entry, or null while unchecked. */
  verifiedBy: string | null;
}
