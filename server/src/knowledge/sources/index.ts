import type { KnowledgeEntry } from '../types.js';
import { AWB_ENTRIES } from './awb.js';
import { PROCEDURE_ENTRIES } from './cjib.js';
import { GEMEENTEWET_ENTRIES } from './gemeentewet.js';
import { WAHV_ENTRIES } from './wahv.js';
import { WOZ_ENTRIES } from './woz.js';

export const ALL_ENTRIES: KnowledgeEntry[] = [
  ...PROCEDURE_ENTRIES,
  ...WAHV_ENTRIES,
  ...GEMEENTEWET_ENTRIES,
  ...WOZ_ENTRIES,
  ...AWB_ENTRIES,
];
