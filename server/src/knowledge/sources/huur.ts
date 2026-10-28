import { CONCEPT, type KnowledgeEntry } from '../types.js';

/** Tenancy law (Burgerlijk Wetboek Boek 7, titel 4). */
export const HUUR_KNOWLEDGE: KnowledgeEntry[] = [
  {
    title: 'Onderhoud en gebreken',
    snippet:
      'De verhuurder moet op verzoek van de huurder gebreken verhelpen, tenzij dat onmogelijk is of uitgaven vergt die redelijkerwijs niet van hem te vergen zijn (art. 7:206 BW). Kleine herstellingen komen voor rekening van de huurder (art. 7:217 BW).',
    basis: ['BW7:206', 'BW7:217'],
    review: CONCEPT,
  },
  {
    title: 'Waarborgsom',
    snippet:
      'De waarborgsom is ten hoogste twee keer de kale huurprijs. De verhuurder betaalt haar binnen veertien dagen na het einde van de huur terug, of binnen dertig dagen als hij schade of nog openstaande huur verrekent; van een verrekening moet hij de huurder schriftelijk op de hoogte stellen met een volledige kostenspecificatie (art. 7:261b BW).',
    basis: ['BW7:261b'],
    review: CONCEPT,
  },
  {
    title: 'Huurverhoging',
    snippet:
      'Een voorstel tot wijziging van de huurprijs moet ten minste twee maanden voor de voorgestelde ingangsdatum schriftelijk worden gedaan, met onder meer de geldende huurprijs, de wijziging en de voorgestelde nieuwe huurprijs (art. 7:252 BW).',
    basis: ['BW7:252'],
    review: CONCEPT,
  },
  {
    title: 'Huurcommissie',
    snippet:
      'Bij geschillen over onder meer de huurprijs, servicekosten, huurverhoging of onderhoudsgebreken kan de huurder in veel gevallen een procedure starten bij de Huurcommissie.',
    basis: [],
    source: { url: 'https://www.huurcommissie.nl', name: 'Huurcommissie' },
    review: CONCEPT,
  },
];
