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
    explanation: 'Altijd bij een verkeersboete van het CJIB: het heet administratief beroep (geen bezwaar) en gaat naar de officier van justitie, binnen zes weken.',
    retrievedAt: null,
    verifiedBy: null,
    title: 'Beroep tegen een CJIB-verkeersboete',
    text:
      'Tegen een verkeersboete die via het CJIB is opgelegd (Wet Mulder / Wahv) stel je binnen zes weken administratief beroep in bij de officier van justitie (artikel 6 Wahv; termijn: artikel 6:7 Awb). Op de beschikking staat waar je het beroepschrift naartoe stuurt.',
    sourceUrl: 'https://wetten.overheid.nl/jci1.3:c:BWBR0004581&artikel=6',
    sourceName: 'Samenvatting FixJeZaak van de Wahv',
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
      'Als de officier van justitie het beroep afwijst, kun je beroep instellen bij de kantonrechter (artikel 9 Wahv). Daarvoor moet je eerst zekerheid stellen: het bedrag van de sanctie, maximaal € 225, plus de administratiekosten (artikel 11 Wahv).',
    sourceUrl: 'https://wetten.overheid.nl/jci1.3:c:BWBR0004581&artikel=6',
    sourceName: 'Samenvatting FixJeZaak van de Wahv',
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
