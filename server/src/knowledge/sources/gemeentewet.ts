import type { KnowledgeEntry } from '../types.js';

/**
 * Gemeentewet (Gemeentewet). Article texts copied verbatim from the official open
 * data (repository.officiele-overheidspublicaties.nl, version 2026-10-01_0).
 * Only the leden named in a title are included. The explanation is ours.
 * Re-check the text when the law changes; a jurist signs off via verifiedBy.
 */
export const GEMEENTEWET_ENTRIES: KnowledgeEntry[] = [
  {
    id: "gemeentewet-225",
    kind: 'wetsartikel',
    law: "Gemeentewet",
    lawShort: "Gemeentewet",
    article: "225",
    title: "Parkeerbelasting en wie die verschuldigd is (lid 1, 3, 5, 6)",
    text: "1. In het kader van de parkeerregulering kunnen de volgende belastingen worden geheven: a. een belasting ter zake van het parkeren van een voertuig op een bij de belastingverordening dan wel krachtens de belastingverordening in de daarin aangewezen gevallen door het college te bepalen plaats, tijdstip en wijze; b. een belasting ter zake van een van gemeentewege verleende vergunning voor het parkeren van een voertuig op de in die vergunning aangegeven plaats en wijze. 3. De belasting, bedoeld in het eerste lid, onderdeel a, wordt geheven van degene die het voertuig heeft geparkeerd. 5. Zolang geen voldoening van de in het eerste lid, onderdeel a, bedoelde belasting heeft plaatsgevonden wordt de houder van het voertuig aangemerkt als degene die het voertuig heeft geparkeerd. Met betrekking tot een motorrijtuig dat is ingeschreven in het kentekenregister, bedoeld in de Wegenverkeerswet 1994, wordt als houder aangemerkt degene op wiens naam het motorrijtuig ten tijde van het parkeren in het register was ingeschreven. De tweede volzin vindt geen toepassing indien: a. blijkt dat het motorrijtuig ten tijde van het parkeren op de naam van een ander in het kentekenregister had moeten staan ingeschreven, in welk geval die ander wordt aangemerkt als degene die het motorrijtuig heeft geparkeerd; b. een voor ten hoogste drie maanden aangegane huurovereenkomst wordt overgelegd waaruit blijkt wie ten tijde van het parkeren ingevolge deze overeenkomst de huurder van het motorrijtuig was, in welk geval de huurder wordt aangemerkt als degene die het motorrijtuig heeft geparkeerd. 6. De belasting wordt niet geheven van degene die ingevolge het vijfde lid is aangemerkt als degene die het voertuig heeft geparkeerd, indien deze aannemelijk maakt dat ten tijde van het parkeren een ander tegen zijn wil van het voertuig gebruik heeft gemaakt en dat hij dit gebruik redelijkerwijs niet heeft kunnen voorkomen.",
    explanation: "Als de vraag is wie heeft geparkeerd, of als het voertuig tegen de wil van de kentekenhouder is gebruikt of kort verhuurd was.",
    topics: ["parkeerbelasting"],
    sourceUrl: "https://wetten.overheid.nl/jci1.3:c:BWBR0005416&artikel=225",
    sourceName: "wetten.overheid.nl — Gemeentewet, geldend vanaf 2026-10-01",
    retrievedAt: '2026-12-19',
    verifiedBy: null,
  },
  {
    id: "gemeentewet-234",
    kind: 'wetsartikel',
    law: "Gemeentewet",
    lawShort: "Gemeentewet",
    article: "234",
    title: "Voldoening en naheffingsaanslag parkeerbelasting (lid 1, 2, 3)",
    text: "1. De belasting, bedoeld in artikel 225, eerste lid, onder a, wordt geheven bij wege van voldoening op aangifte dan wel op andere wijze. 2. Als voldoening op aangifte wordt uitsluitend aangemerkt: a. het bij de aanvang van het parkeren in werking stellen van een parkeermeter of een parkeerautomaat op de daartoe bestemde wijze en met inachtneming van de door het college gestelde voorschriften; b. indien ingevolge artikel 235, eerste lid, een wielklem is aangebracht, de voldoening op aangifte op de door het college bepaalde wijze. 3. Ingeval een naheffingsaanslag wordt opgelegd, wordt deze berekend over een parkeerduur van een uur, tenzij aannemelijk is dat het voertuig langer dan een uur zonder betaling geparkeerd heeft gestaan.",
    explanation: "Als de gebruiker wel heeft betaald, of als de naheffingsaanslag over meer dan een uur is berekend zonder dat aannemelijk is dat langer is geparkeerd.",
    topics: ["parkeerbelasting"],
    sourceUrl: "https://wetten.overheid.nl/jci1.3:c:BWBR0005416&artikel=234",
    sourceName: "wetten.overheid.nl — Gemeentewet, geldend vanaf 2026-10-01",
    retrievedAt: '2026-12-19',
    verifiedBy: null,
  },
];
