import { CONCEPT, type KnowledgeEntry } from '../types.js';

/** Consumer sales (Burgerlijk Wetboek Boek 6 en 7). */
export const CONSUMENT_KNOWLEDGE: KnowledgeEntry[] = [
  {
    title: 'Wettelijke garantie (conformiteit)',
    snippet:
      'Een gekocht product moet de eigenschappen hebben die de koper op grond van de overeenkomst mocht verwachten, waaronder die voor normaal gebruik (art. 7:17 BW). Is dat niet zo, dan kan de koper herstel of vervanging eisen (art. 7:21 BW); bij een consumentenkoop kan hij daarnaast onder voorwaarden de koop ontbinden of de prijs verminderen (art. 7:22 BW). Dit geldt naast een eventuele fabrieksgarantie.',
    basis: ['BW7:17', 'BW7:21', 'BW7:22'],
    review: CONCEPT,
  },
  {
    title: 'Bewijsvermoeden eerste jaar',
    snippet:
      'Bij een consumentenkoop wordt vermoed dat een product bij aflevering al niet aan de overeenkomst beantwoordde als de afwijking zich binnen één jaar na aflevering openbaart, tenzij de verkoper anders aantoont of de aard van het product of de afwijking zich daartegen verzet (art. 7:18a BW).',
    basis: ['BW7:18a'],
    review: CONCEPT,
  },
  {
    title: 'Gebrek tijdig melden',
    snippet:
      'De koper moet een gebrek binnen bekwame tijd na ontdekking aan de verkoper melden; bij een consumentenkoop is een melding binnen twee maanden na ontdekking in elk geval tijdig (art. 7:23 BW).',
    basis: ['BW7:23'],
    review: CONCEPT,
  },
  {
    title: 'Herroepingsrecht bij online kopen',
    snippet:
      'Bij een koop op afstand (bijvoorbeeld online) mag de consument de overeenkomst zonder opgave van redenen ontbinden binnen veertien dagen, bij een koop in de regel gerekend vanaf de dag van ontvangst (art. 6:230o BW). De verkoper betaalt dan uiterlijk binnen veertien dagen na ontvangst van de ontbinding alles terug, inclusief de leveringskosten (art. 6:230r BW).',
    basis: ['BW6:230o', 'BW6:230r'],
    review: CONCEPT,
  },
  {
    title: 'Ingebrekestelling',
    snippet:
      'De verkoper komt in verzuim als hij schriftelijk in gebreke is gesteld met een redelijke termijn om alsnog na te komen, en nakoming binnen die termijn uitblijft (art. 6:82 BW).',
    basis: ['BW6:82'],
    review: CONCEPT,
  },
];
