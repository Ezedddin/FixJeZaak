import type { KnowledgeEntry } from '../types.js';

/**
 * Procedural entries: where and how to object. Paraphrased from the
 * authority's own pages, so they carry no article number; the law articles
 * themselves are in the other files in this folder.
 */
export const PROCEDURE_ENTRIES: KnowledgeEntry[] = [
  {
    id: 'procedure-cjib-termijn',
    kind: 'procedure',
    topics: ['verkeersboete'],
    explanation: 'Je kunt het beroep instellen tegen elke verkeersboete van het CJIB. De termijn is kort: zonder beroep binnen 6 weken staat de boete vast.',
    retrievedAt: null,
    verifiedBy: null,
    title: 'Bezwaartermijn CJIB-verkeersboete',
    text:
      'Tegen een verkeersboete die via het CJIB is opgelegd (Wet Mulder / WAHV) kun je binnen 6 weken na de dagtekening van de beschikking beroep instellen bij het CJIB.',
    sourceUrl: 'https://www.cjib.nl/onderwerpen/beroep-aantekenen',
    sourceName: 'CJIB — Beroep aantekenen',
  },
  {
    id: 'procedure-cjib-kantonrechter',
    kind: 'procedure',
    topics: ['verkeersboete'],
    explanation: 'Na een afwijzing van het beroep is de kantonrechter de volgende stap.',
    retrievedAt: null,
    verifiedBy: null,
    title: 'Vervolgstap na afwijzing',
    text:
      'Als het beroep bij het CJIB wordt afgewezen, kun je in beroep gaan bij de kantonrechter. Hier zijn geen extra kosten aan verbonden.',
    sourceUrl: 'https://www.cjib.nl/onderwerpen/beroep-aantekenen',
    sourceName: 'CJIB — Beroep aantekenen',
  },
  {
    id: 'procedure-parkeerbelasting-termijn',
    kind: 'procedure',
    topics: ['parkeerbelasting'],
    explanation: 'Bij elke naheffingsaanslag parkeerbelasting: binnen 6 weken bezwaar maken bij de heffingsambtenaar van de gemeente.',
    retrievedAt: null,
    verifiedBy: null,
    title: 'Bezwaartermijn gemeentelijke parkeerbelasting',
    text:
      'Tegen een naheffingsaanslag parkeerbelasting van een gemeente kun je binnen 6 weken na dagtekening bezwaar maken bij de gemeente (heffingsambtenaar).',
    sourceUrl: 'https://www.rijksoverheid.nl/onderwerpen/bezwaar-en-beroep',
    sourceName: 'Rijksoverheid — Bezwaar en beroep',
  },
];
