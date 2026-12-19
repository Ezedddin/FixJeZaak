import { describe, expect, it } from 'vitest';
import { deadlineForPrompt, deadlineStatus } from '../src/agent/factsText.js';
import { legalSourcesForCase } from '../src/knowledge/index.js';
import type { CaseFacts } from '../src/types.js';

const today = new Date(Date.UTC(2026, 11, 19));
const fact = (value: string) => ({ value, source: 'document', needsConfirmation: false }) as CaseFacts[string];

describe('deadline status', () => {
  it('treats a stated deadline in the past as expired', () => {
    expect(deadlineStatus({ objection_deadline: fact('2026-12-01') }, today)).toBe('verstreken');
    expect(deadlineStatus({ objection_deadline: fact('31-12-2026') }, today)).toBe('loopt_nog');
  });

  it('only says "possibly expired" for an old document date', () => {
    expect(deadlineStatus({ date: fact('2026-02-27') }, today)).toBe('mogelijk_verstreken');
    expect(deadlineStatus({ date: fact('2026-11-14') }, today)).toBe('loopt_nog');
    expect(deadlineStatus({}, today)).toBe('onbekend');
  });

  it('gives the model the date and the status, so it does no date arithmetic', () => {
    expect(deadlineForPrompt({ date: fact('2026-02-27') }, today)).toMatch(/^Datum vandaag: 2026-12-19\. Termijn: mogelijk verstreken/);
  });

  it('supplies the late-filing article for every case type that has sources', () => {
    const woz = legalSourcesForCase('overheid', { authority: fact('Gemeente Utrecht') }, 'WOZ-waarde te hoog');
    expect(woz.map((e) => e.id)).toContain('awb-6-11');
    const flits = legalSourcesForCase('boete', { authority: fact('CJIB') }, 'geflitst op de A2');
    expect(flits.map((e) => e.id)).toContain('awb-6-11');
  });
});
