import { LAWS, type ArticleRef, type LawKey } from './laws/catalog.js';

/**
 * Finds the statute citations in a generated text ("artikel 7:670b BW",
 * "art. 6:7 Awb", "artikelen 7:21 en 7:22 BW", "artikel 6 WAHV") so a draft
 * can be checked against the articles it was allowed to rely on.
 *
 * Deliberately conservative in what it lets through: a citation of a statute
 * we don't know, or a book-and-article number we can't tie to one, counts as
 * unsupported. A bare number with no statute ("artikel 5 van de
 * huurovereenkomst") is a contract clause, not law, and is ignored.
 */

export interface Citation {
  raw: string;
  /** The article it resolves to, or null if it can't be tied to a known one. */
  ref: ArticleRef | null;
  /** Set for "artikel 7:670b" without a statute: the number, to be matched
   * against the articles that are allowed. */
  unqualified?: string;
}

type Statute = 'BW' | 'AWB' | 'WAHV' | 'BIK' | 'OTHER';

const STATUTES: Array<{ re: RegExp; statute: Statute }> = [
  { re: /^(?:van\s+(?:het\s+)?)?(?:Burgerlijk\s+Wetboek|BW)\b/i, statute: 'BW' },
  { re: /^(?:van\s+(?:de\s+)?)?(?:Algemene\s+wet\s+bestuursrecht|Awb)\b/i, statute: 'AWB' },
  {
    re: /^(?:van\s+(?:de\s+)?)?(?:Wet\s+administratiefrechtelijke\s+handhaving\s+verkeersvoorschriften|WAHV|Wet\s+Mulder)\b/i,
    statute: 'WAHV',
  },
  { re: /^(?:van\s+(?:het\s+)?)?Besluit\s+vergoeding\s+voor\s+buitengerechtelijke\s+incassokosten\b/i, statute: 'BIK' },
  // Any other statute or regulation by name.
  { re: /^(?:van\s+(?:de|het)\s+)?[\p{L}-]*(?:wet|wetboek|besluit|regeling|verordening)\b/iu, statute: 'OTHER' },
];

const BOOK = /^(?:van\s+)?Boek\s+(\d+)\s+(?:van\s+(?:het\s+)?)?(?:Burgerlijk\s+Wetboek|BW)\b/i;
const START = /\bart(?:ikel(?:en)?|t?\.)\s*/gi;
const NUMBER = /^(\d+(?::\d+)?[a-z]*)(?:\s*,?\s*(?:lid|leden)\s+\d+(?:\s*(?:,|en)\s*\d+)*)?(?:\s*,?\s*(?:aanhef\s+en\s+)?(?:onder(?:deel)?|sub)\s+[a-z0-9°]+)?/i;
const SEPARATOR = /^\s*(?:,|en|of|tot\s+en\s+met|t\/m)\s*/i;

function lawKey(statute: Statute, book: string | undefined): LawKey | null {
  if (statute === 'BW') return book && `BW${book}` in LAWS ? (`BW${book}` as LawKey) : null;
  if (statute === 'AWB' || statute === 'WAHV' || statute === 'BIK') return statute;
  return null;
}

function resolve(nr: string, statute: Statute | null, book: string | undefined): ArticleRef | null {
  const [first, second] = nr.split(':');
  if (statute === null || statute === 'OTHER') return null;
  if (statute === 'BW') {
    const key = second ? lawKey('BW', first) : lawKey('BW', book);
    return key ? (`${key}:${second ?? first}` as ArticleRef) : null;
  }
  const key = lawKey(statute, undefined)!;
  return `${key}:${nr}` as ArticleRef;
}

export function findCitations(text: string): Citation[] {
  const citations: Citation[] = [];
  for (const match of text.matchAll(START)) {
    let rest = text.slice(match.index + match[0].length);
    const numbers: string[] = [];
    let numberMatch = NUMBER.exec(rest);
    while (numberMatch) {
      numbers.push(numberMatch[1]);
      rest = rest.slice(numberMatch[0].length);
      const separator = SEPARATOR.exec(rest);
      if (!separator) break;
      const next = NUMBER.exec(rest.slice(separator[0].length));
      if (!next) break;
      rest = rest.slice(separator[0].length);
      numberMatch = next;
    }
    if (numbers.length === 0) continue;

    const tail = rest.replace(/^\s*,?\s*/, '');
    const bookMatch = BOOK.exec(tail);
    const named = bookMatch ? null : STATUTES.map((s) => ({ ...s, match: s.re.exec(tail) })).find((s) => s.match);
    const statute: Statute | null = bookMatch ? 'BW' : (named?.statute ?? null);
    const statuteText = (bookMatch ?? named?.match)?.[0];
    // For a statute we don't know, keep the words after its name ("2014").
    const extra = named?.statute === 'OTHER' ? (/^\s*\d+/.exec(tail.slice(statuteText!.length))?.[0] ?? '') : '';
    const raw = [text.slice(match.index, text.length - rest.length).trim(), statuteText ? statuteText + extra : '']
      .filter(Boolean)
      .join(' ');

    for (const nr of numbers) {
      if (statute === null) {
        // A bare "artikel 5" is a contract clause; "artikel 7:670b" is law
        // with the statute left out.
        if (nr.includes(':')) citations.push({ raw, ref: null, unqualified: nr });
        continue;
      }
      citations.push({ raw, ref: resolve(nr, statute, bookMatch?.[1]) });
    }
  }
  return citations;
}

/** The citations in `text` that are not among `allowed`. A citation without
 * a statute ("artikel 7:670b") passes only if exactly one allowed article
 * has that number. */
export function unsupportedCitations(text: string, allowed: Set<ArticleRef>): string[] {
  const unsupported = new Set<string>();
  for (const citation of findCitations(text)) {
    if (citation.ref && allowed.has(citation.ref)) continue;
    if (citation.unqualified) {
      const [book, nr] = citation.unqualified.split(':');
      const readings = [`BW${book}:${nr}`, `AWB:${citation.unqualified}`].filter((r) => allowed.has(r as ArticleRef));
      if (readings.length === 1) continue;
    }
    unsupported.add(citation.raw);
  }
  return [...unsupported];
}
