import { describe, expect, it } from 'vitest';
import { buildLetter, numberAttachments, procedureForCase, stripFrame } from '../src/agent/letterFrame.js';
import type { CaseFacts } from '../src/types.js';

const fact = (value: string | number) => ({ value, source: 'document', needsConfirmation: false }) as CaseFacts[string];

describe('letter frame', () => {
  it('picks the procedure from the case', () => {
    expect(procedureForCase('boete', { authority: fact('CJIB'), offence: fact('snelheidsovertreding') })).toBe('administratief_beroep');
    expect(procedureForCase('boete', { authority: fact('Gemeente Amsterdam'), offence: fact('naheffingsaanslag parkeerbelasting') })).toBe('bezwaar_parkeerbelasting');
    expect(procedureForCase('overheid', { authority: fact('Gemeente Utrecht') }, 'De WOZ-waarde is te hoog')).toBe('bezwaar_woz');
  });

  it('wraps the body in a fixed header and closing', () => {
    const { paragraphs, attachments } = buildLetter({
      procedure: 'administratief_beroep',
      facts: { authority: fact('CJIB'), reference_number: fact('CJIB-2026-1') },
      body: ['Hierbij stel ik administratief beroep in.', 'Ik voeg bewijs bij [bijlage: foto van de matrixborden].', 'Ik verzoek u de beschikking te vernietigen.'],
    });
    expect(paragraphs[0]).toBe(
      '[naam]\n[adres]\n[postcode en woonplaats]\nGeboortedatum: [geboortedatum]\nGeboorteplaats: [geboorteplaats]\nBankrekeningnummer: [bankrekeningnummer]\nKenteken: [kenteken]',
    );
    expect(paragraphs[1]).toBe('Aan de officier van justitie\n[adres zoals vermeld op de beschikking]');
    expect(paragraphs[2]).toBe('[woonplaats], [datum]');
    expect(paragraphs[3]).toContain('CJIB-nummer / beschikkingsnummer: CJIB-2026-1');
    expect(paragraphs[4]).toBe('Geachte heer/mevrouw,');
    expect(paragraphs[5]).toBe('Hierbij stel ik administratief beroep in.');
    expect(paragraphs[6]).toBe('Ik voeg bewijs bij foto van de matrixborden (bijlage 2).');
    expect(paragraphs.at(-2)).toBe('Hoogachtend,\n[handtekening]\n[naam]');
    expect(paragraphs.at(-1)).toBe('Bijlagen:\n1. kopie van het besluit waartegen dit stuk is gericht\n2. foto van de matrixborden');
    expect(attachments).toHaveLength(2);
  });

  it('addresses a parking objection to the heffingsambtenaar of the municipality', () => {
    const { paragraphs } = buildLetter({
      procedure: 'bezwaar_parkeerbelasting',
      facts: { authority: fact('Gemeente Amsterdam') },
      body: ['Hierbij maak ik bezwaar.'],
    });
    expect(paragraphs[1]).toBe('Aan de heffingsambtenaar van Gemeente Amsterdam\n[adres zoals vermeld op de aanslag]');
    expect(paragraphs[3]).toContain('Kenmerk: [kenmerk zoals vermeld op het besluit]');
  });

  it('drops a header and closing the model wrote anyway', () => {
    expect(
      stripFrame([
        '[naam]\n[adres]\nGeboortedatum: [geboortedatum]',
        'Aan de officier van justitie',
        'Betreft: beroep',
        'Geachte heer/mevrouw,',
        'Hierbij stel ik beroep in.',
        'Ik verzoek vernietiging.',
        'Met vriendelijke groet,',
        '[handtekening]\n[naam]',
      ]),
    ).toEqual(['Hierbij stel ik beroep in.', 'Ik verzoek vernietiging.']);
  });

  it('numbers repeated attachments once', () => {
    const { body, attachments } = numberAttachments(['A [bijlage: app-bevestiging]', 'B [bijlage: App-bevestiging.]']);
    expect(body).toEqual(['A app-bevestiging (bijlage 2)', 'B App-bevestiging (bijlage 2)']);
    expect(attachments).toEqual(['kopie van het besluit waartegen dit stuk is gericht', 'app-bevestiging']);
  });

  it('handles placeholders inside a marker and markers after a sentence', () => {
    const { body, attachments } = numberAttachments([
      'Ik voeg [bijlage: bewijs dat mijn kenteken [kenteken] is, zoals het kentekenbewijs] bij.',
      'Ik heb betaald. [bijlage: betalingsbevestiging]',
      'Ter onderbouwing voeg ik het volgende bij: [bijlage: foto van de borden].',
    ]);
    expect(body).toEqual([
      'Ik voeg bewijs dat mijn kenteken [kenteken] is, zoals het kentekenbewijs (bijlage 2) bij.',
      'Ik heb betaald. (zie bijlage 3)',
      'Ter onderbouwing voeg ik het volgende bij: foto van de borden (bijlage 4).',
    ]);
    expect(attachments[1]).toBe('bewijs dat mijn kenteken [kenteken] is, zoals het kentekenbewijs');
  });

  it('puts a space after the late-filing marker', () => {
    const { paragraphs } = buildLetter({
      procedure: 'bezwaar_woz',
      facts: {},
      body: ['Hierbij maak ik bezwaar.', '[alleen opnemen als de termijn verstreken is]Ik verzoek u.'],
    });
    expect(paragraphs).toContain('[alleen opnemen als de termijn verstreken is] Ik verzoek u.');
  });
});
