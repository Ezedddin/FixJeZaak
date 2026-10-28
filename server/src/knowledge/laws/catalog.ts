/**
 * The statutes FixJeZaak relies on, and which of their articles. The article
 * texts themselves are not written here: `npm run laws:sync` fetches them
 * from the official Basiswettenbestand (wetten.overheid.nl) into
 * `data.json`. Choosing articles is a legal judgement — changes to this list
 * belong with a jurist.
 */

export interface LawDefinition {
  /** Basiswettenbestand id, e.g. BWBR0005290. */
  bwbId: string;
  title: string;
  /** How an article is cited in text: "7:670b BW", "6:7 Awb", "6 WAHV". */
  cite: (nr: string) => string;
  articles: string[];
}

export const LAWS = {
  BW3: {
    bwbId: 'BWBR0005291',
    title: 'Burgerlijk Wetboek Boek 3',
    cite: (nr) => `3:${nr} BW`,
    articles: ['308'],
  },
  BW6: {
    bwbId: 'BWBR0005289',
    title: 'Burgerlijk Wetboek Boek 6',
    cite: (nr) => `6:${nr} BW`,
    articles: ['82', '96', '119', '230o', '230r'],
  },
  BW7: {
    bwbId: 'BWBR0005290',
    title: 'Burgerlijk Wetboek Boek 7',
    cite: (nr) => `7:${nr} BW`,
    articles: [
      // Koop
      '17', '18a', '21', '22', '23', '28',
      // Huur
      '206', '217', '252', '261b',
      // Arbeid
      '625', '668', '669', '670b', '671', '673',
    ],
  },
  AWB: {
    bwbId: 'BWBR0005537',
    title: 'Algemene wet bestuursrecht',
    cite: (nr) => `${nr} Awb`,
    articles: ['6:5', '6:7', '6:8', '6:11', '7:2', '7:10'],
  },
  WAHV: {
    bwbId: 'BWBR0004581',
    title: 'Wet administratiefrechtelijke handhaving verkeersvoorschriften',
    cite: (nr) => `${nr} WAHV`,
    articles: ['6', '9', '11'],
  },
  BIK: {
    bwbId: 'BWBR0031432',
    title: 'Besluit vergoeding voor buitengerechtelijke incassokosten',
    cite: (nr) => `${nr} Besluit vergoeding voor buitengerechtelijke incassokosten`,
    articles: ['2'],
  },
} satisfies Record<string, LawDefinition>;

export type LawKey = keyof typeof LAWS;

/** An article reference as used in the knowledge entries: "BW7:670b", "AWB:6:7". */
export type ArticleRef = `${LawKey}:${string}`;

export function parseArticleRef(ref: string): { law: LawKey; nr: string } {
  const index = ref.indexOf(':');
  const law = ref.slice(0, index) as LawKey;
  if (index < 0 || !(law in LAWS)) throw new Error(`Unknown law in article reference: ${ref}`);
  return { law, nr: ref.slice(index + 1) };
}
