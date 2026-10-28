import { CONCEPT, type KnowledgeEntry } from '../types.js';

/** Traffic fines under the Wet Mulder (WAHV), and municipal parking charges. */
export const CJIB_KNOWLEDGE: KnowledgeEntry[] = [
  {
    title: 'Beroep bij de officier van justitie',
    snippet:
      'Tegen een verkeersboete onder de Wet Mulder kan degene aan wie de beschikking is gericht beroep instellen bij de officier van justitie (art. 6 WAHV). De termijn daarvoor is zes weken (art. 6:7 Awb).',
    basis: ['WAHV:6', 'AWB:6:7'],
    review: CONCEPT,
  },
  {
    title: 'Vervolgstap na afwijzing: kantonrechter',
    snippet:
      'Tegen de beslissing van de officier van justitie kan beroep worden ingesteld bij de kantonrechter; het beroepschrift wordt ingediend bij de officier van justitie die heeft beslist (art. 9 WAHV). Ook daarvoor geldt een termijn van zes weken (art. 6:7 Awb).',
    basis: ['WAHV:9', 'AWB:6:7'],
    review: CONCEPT,
  },
  {
    title: 'Zekerheidstelling bij beroep bij de kantonrechter',
    snippet:
      'Bij beroep bij de kantonrechter moet de indiener zekerheid stellen voor de boete en de administratiekosten; bij een boete van € 225 of meer is dat € 225 plus de administratiekosten. De officier van justitie wijst daarop, en de zekerheid moet binnen twee weken worden gesteld, anders is het beroep niet-ontvankelijk (art. 11 WAHV).',
    basis: ['WAHV:11'],
    review: CONCEPT,
  },
  {
    title: 'Bezwaar tegen gemeentelijke parkeerbelasting',
    snippet:
      'Tegen een naheffingsaanslag parkeerbelasting van een gemeente maak je bezwaar bij de gemeente (de heffingsambtenaar), binnen zes weken.',
    basis: [],
    source: { url: 'https://www.rijksoverheid.nl/onderwerpen/bezwaar-en-beroep', name: 'Rijksoverheid — Bezwaar en beroep' },
    review: CONCEPT,
  },
];
