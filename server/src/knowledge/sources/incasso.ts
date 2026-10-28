import { CONCEPT, type KnowledgeEntry } from '../types.js';

/** Debt collection against consumers. */
export const INCASSO_KNOWLEDGE: KnowledgeEntry[] = [
  {
    title: 'Veertiendagenbrief',
    snippet:
      'Bij een consument mag een schuldeiser pas incassokosten rekenen nadat hij de consument na het intreden van het verzuim vruchteloos heeft aangemaand om binnen veertien dagen te betalen, met vermelding van de gevolgen van niet betalen, waaronder de kosten die hij dan rekent (art. 6:96 lid 6 BW).',
    basis: ['BW6:96'],
    review: CONCEPT,
  },
  {
    title: 'Maximale incassokosten',
    snippet:
      'De incassokosten zijn wettelijk begrensd: 15% over de eerste € 2.500 van de hoofdsom, 10% over de volgende € 2.500, 5% over de volgende € 5.000, 1% over de volgende € 190.000 en 0,5% over het meerdere, met een minimum van € 40 en een maximum van € 6.775 (art. 2 Besluit vergoeding voor buitengerechtelijke incassokosten). Voor consumenten mag daar niet ten nadele van worden afgeweken (art. 6:96 lid 5 BW).',
    basis: ['BIK:2', 'BW6:96'],
    review: CONCEPT,
  },
  {
    title: 'Wettelijke rente',
    snippet:
      'Bij te late betaling van een geldsom is de schadevergoeding de wettelijke rente over de tijd dat de schuldenaar in verzuim is (art. 6:119 BW).',
    basis: ['BW6:119'],
    review: CONCEPT,
  },
  {
    title: 'Verjaring',
    snippet:
      'Bij een consumentenkoop verjaart de vordering tot betaling van de koopprijs na twee jaar (art. 7:28 BW). Vorderingen tot betaling van onder meer huur, rente en andere bedragen die per jaar of korter moeten worden betaald, verjaren na vijf jaar (art. 3:308 BW).',
    basis: ['BW7:28', 'BW3:308'],
    review: CONCEPT,
  },
  {
    title: 'Vordering betwisten',
    snippet:
      'Vind je een vordering niet (helemaal) terecht, dan kun je die schriftelijk en gemotiveerd betwisten bij de schuldeiser of het incassobureau en om een onderbouwing vragen.',
    basis: [],
    source: { url: 'https://www.juridischloket.nl', name: 'Het Juridisch Loket' },
    review: CONCEPT,
  },
];
