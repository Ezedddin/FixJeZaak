import { CONCEPT, type KnowledgeEntry } from '../types.js';

/** Objecting to a government decision (Algemene wet bestuursrecht). */
export const AWB_KNOWLEDGE: KnowledgeEntry[] = [
  {
    title: 'Bezwaartermijn overheidsbesluit',
    snippet:
      'De termijn voor het indienen van een bezwaarschrift is zes weken (art. 6:7 Awb). Die termijn begint op de dag na de dag waarop het besluit op de voorgeschreven wijze is bekendgemaakt (art. 6:8 Awb).',
    basis: ['AWB:6:7', 'AWB:6:8'],
    review: CONCEPT,
  },
  {
    title: 'Inhoud van een bezwaarschrift',
    snippet:
      'Een bezwaarschrift wordt ondertekend en bevat ten minste de naam en het adres van de indiener, de dagtekening, een omschrijving van het besluit waartegen het bezwaar is gericht, en de gronden van het bezwaar (art. 6:5 Awb).',
    basis: ['AWB:6:5'],
    review: CONCEPT,
  },
  {
    title: 'Te laat ingediend bezwaar',
    snippet:
      'Een te laat ingediend bezwaar wordt niet-ontvankelijk verklaard, tenzij redelijkerwijs niet kan worden geoordeeld dat de indiener in verzuim is geweest (art. 6:11 Awb).',
    basis: ['AWB:6:11'],
    review: CONCEPT,
  },
  {
    title: 'Horen en beslistermijn',
    snippet:
      'Voordat het bestuursorgaan op het bezwaar beslist, stelt het belanghebbenden in de gelegenheid te worden gehoord (art. 7:2 Awb). Het beslist binnen zes weken, of binnen twaalf weken als er een bezwaaradviescommissie is, gerekend vanaf de dag na afloop van de bezwaartermijn; het kan de beslissing met ten hoogste zes weken verdagen (art. 7:10 Awb).',
    basis: ['AWB:7:2', 'AWB:7:10'],
    review: CONCEPT,
  },
];
