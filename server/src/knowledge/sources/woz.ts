import type { KnowledgeEntry } from '../types.js';

/**
 * Wet waardering onroerende zaken (Wet WOZ). Article texts copied verbatim from the official open
 * data (repository.officiele-overheidspublicaties.nl, version 2026-07-01_0).
 * Only the leden named in a title are included. The explanation is ours.
 * Re-check the text when the law changes; a jurist signs off via verifiedBy.
 */
export const WOZ_ENTRIES: KnowledgeEntry[] = [
  {
    id: "wet-woz-17",
    kind: 'wetsartikel',
    law: "Wet waardering onroerende zaken",
    lawShort: "Wet WOZ",
    article: "17",
    title: "Hoe de WOZ-waarde wordt bepaald (lid 1, 2)",
    text: "1. Aan een onroerende zaak wordt een waarde toegekend. 2. De waarde wordt bepaald op de waarde die aan de onroerende zaak dient te worden toegekend, indien de volle en onbezwaarde eigendom daarvan zou kunnen worden overgedragen en de verkrijger de zaak in de staat waarin die zich bevindt, onmiddellijk en in volle omvang in gebruik zou kunnen nemen.",
    explanation: "Als de WOZ-waarde hoger lijkt dan wat de woning in de vrije verkoop zou opbrengen, bijvoorbeeld blijkend uit verkoopprijzen van vergelijkbare woningen.",
    topics: ["woz"],
    sourceUrl: "https://wetten.overheid.nl/jci1.3:c:BWBR0007119&artikel=17",
    sourceName: "wetten.overheid.nl — Wet WOZ, geldend vanaf 2026-07-01",
    retrievedAt: '2026-12-19',
    verifiedBy: null,
  },
  {
    id: "wet-woz-18",
    kind: 'wetsartikel',
    law: "Wet waardering onroerende zaken",
    lawShort: "Wet WOZ",
    article: "18",
    title: "Waardepeildatum (lid 1, 2)",
    text: "1. De waarde van een onroerende zaak wordt bepaald naar de waarde die de zaak op de waardepeildatum heeft naar de staat waarin de zaak op die datum verkeert. 2. De waardepeildatum ligt één jaar voor het begin van het kalenderjaar waarvoor de waarde wordt vastgesteld.",
    explanation: "Als de waarde moet worden vergeleken met verkopen rond de waardepeildatum (één jaar voor het belastingjaar), of als de staat van de woning op die datum anders was.",
    topics: ["woz"],
    sourceUrl: "https://wetten.overheid.nl/jci1.3:c:BWBR0007119&artikel=18",
    sourceName: "wetten.overheid.nl — Wet WOZ, geldend vanaf 2026-07-01",
    retrievedAt: '2026-12-19',
    verifiedBy: null,
  },
  {
    id: "wet-woz-40",
    kind: 'wetsartikel',
    law: "Wet waardering onroerende zaken",
    lawShort: "Wet WOZ",
    article: "40",
    title: "Recht op de gegevens achter de WOZ-waarde (lid 2)",
    text: "2. De in artikel 1, tweede lid, bedoelde gemeenteambtenaar verstrekt uitsluitend aan degene te wiens aanzien een beschikking is genomen, op verzoek een afschrift van de gegevens die ten grondslag liggen aan de vastgestelde waarde.",
    explanation: "Als de gebruiker het taxatieverslag of de vergelijkingsobjecten wil zien om de waarde te controleren.",
    topics: ["woz"],
    sourceUrl: "https://wetten.overheid.nl/jci1.3:c:BWBR0007119&artikel=40",
    sourceName: "wetten.overheid.nl — Wet WOZ, geldend vanaf 2026-07-01",
    retrievedAt: '2026-12-19',
    verifiedBy: null,
  },
];
