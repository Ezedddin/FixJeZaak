import { CONCEPT, type KnowledgeEntry } from '../types.js';

/** Employment law (Burgerlijk Wetboek Boek 7, titel 10). */
export const ARBEID_KNOWLEDGE: KnowledgeEntry[] = [
  {
    title: 'Opzegging door de werkgever',
    snippet:
      'De werkgever kan de arbeidsovereenkomst niet rechtsgeldig opzeggen zonder schriftelijke instemming van de werknemer, tenzij er onder meer toestemming van het UWV is, de opzegging tijdens de proeftijd gebeurt of er een dringende reden is (art. 7:671 BW). Opzegging vereist bovendien een redelijke grond, en herplaatsing in een andere passende functie moet niet mogelijk zijn of niet in de rede liggen (art. 7:669 BW). Een werknemer die met opzegging instemt, kan die instemming binnen veertien dagen zonder opgaaf van redenen schriftelijk herroepen (art. 7:671 BW).',
    basis: ['BW7:671', 'BW7:669'],
    review: CONCEPT,
  },
  {
    title: 'Bedenktermijn vaststellingsovereenkomst',
    snippet:
      'Een beëindigingsovereenkomst moet schriftelijk zijn. De werknemer mag haar binnen veertien dagen na totstandkoming zonder opgaaf van redenen schriftelijk ontbinden; vermeldt de overeenkomst dat recht niet, dan is de termijn drie weken (art. 7:670b BW).',
    basis: ['BW7:670b'],
    review: CONCEPT,
  },
  {
    title: 'Transitievergoeding',
    snippet:
      'De werkgever is een transitievergoeding verschuldigd als hij de arbeidsovereenkomst opzegt, deze op zijn verzoek wordt ontbonden, of een tijdelijk contract op zijn initiatief niet wordt voortgezet. De vergoeding is een derde maandloon per gewerkt jaar, en naar evenredigheid voor een kortere periode (art. 7:673 BW).',
    basis: ['BW7:673'],
    review: CONCEPT,
  },
  {
    title: 'Aanzegverplichting tijdelijk contract',
    snippet:
      'Bij een tijdelijk contract van zes maanden of langer moet de werkgever uiterlijk een maand voor het einde schriftelijk laten weten of het wordt voortgezet, en zo ja onder welke voorwaarden. Doet hij dat helemaal niet, dan is hij een vergoeding van één maandloon verschuldigd; doet hij het te laat, dan naar rato (art. 7:668 BW).',
    basis: ['BW7:668'],
    review: CONCEPT,
  },
  {
    title: 'Te laat betaald loon',
    snippet:
      'Betaalt de werkgever het loon door eigen toedoen later dan de derde werkdag na de betaaldatum, dan heeft de werknemer recht op een verhoging: vijf procent per dag voor de vierde tot en met de achtste werkdag en daarna een procent per werkdag, tot ten hoogste de helft van het verschuldigde loon. De rechter kan de verhoging matigen (art. 7:625 BW).',
    basis: ['BW7:625'],
    review: CONCEPT,
  },
];
