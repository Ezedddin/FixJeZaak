import type { GeneratedLegalDocument } from '@/types';

/**
 * The full letter text for sharing. Letters from the backend carry their own
 * header (sender, recipient, subject) and closing; older letters do not, so
 * those get a short header here.
 */
export function letterText(doc: GeneratedLegalDocument): string {
  const hasHeader = doc.paragraphs.some((p) => p.startsWith('Betreft:') || p.includes('\nBetreft:'));
  if (hasHeader) return doc.paragraphs.join('\n\n');
  const header = [`Aan: ${doc.recipient}`, `Betreft: ${doc.subject}`];
  if (doc.reference) header.push(`Kenmerk: ${doc.reference}`);
  return [header.join('\n'), ...doc.paragraphs].join('\n\n');
}
