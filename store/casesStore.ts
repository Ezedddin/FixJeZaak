import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type {
  Analysis,
  CaseMandate,
  CaseResponse,
  CaseEvent,
  CaseStatus,
  Evidence,
  GeneratedLegalDocument,
  LegalCase,
  LegalDocument,
  RecommendedAction,
} from '@/types';
import { generateId } from '@/utils/id';

interface CasesState {
  cases: LegalCase[];
  addCase: (legalCase: LegalCase) => void;
  patchCase: (id: string, patch: Partial<LegalCase>) => void;
  addTimelineEvent: (id: string, event: Omit<CaseEvent, 'id'>) => void;
  addDocument: (id: string, doc: LegalDocument) => void;
  updateDocument: (caseId: string, docId: string, patch: Partial<LegalDocument>) => void;
  upsertEvidence: (caseId: string, evidence: Evidence) => void;
  setAnalysis: (caseId: string, analysis: Analysis) => void;
  setRecommendedActions: (caseId: string, actions: RecommendedAction[]) => void;
  selectAction: (caseId: string, actionId: string) => void;
  setGeneratedDocument: (caseId: string, doc: GeneratedLegalDocument) => void;
  approveGeneratedDocument: (caseId: string) => void;
  setStatus: (caseId: string, status: CaseStatus, nextAction?: string) => void;
  submitCase: (caseId: string) => void;
  setMandate: (caseId: string, mandate: CaseMandate) => void;
  revokeMandate: (caseId: string) => void;
  markFilingRequested: (caseId: string) => void;
  addResponses: (caseId: string, responses: CaseResponse[]) => void;
  markFiledByFixJeZaak: (caseId: string, filing: { submittedAt: string; juristName?: string; note?: string }) => void;
}

const DEMO_CASE_IDS = [
  'case_parkeerboete_amsterdam',
  'case_arbeidsovereenkomst',
  'case_ontslag_werkgever',
  'case_garantie_laptop',
  'case_parkeerboete_utrecht',
  'case_parkeerboete_denhaag',
];

function touch(legalCase: LegalCase): LegalCase {
  return { ...legalCase, updatedAt: new Date().toISOString() };
}

const AUTHORITY_FALLBACK = 'De instantie';

/** Moves a case along for one new letter from the authority. */
function applyResponse(c: LegalCase, response: CaseResponse): LegalCase {
  const authority = c.mandate?.authority ?? c.generatedDocument?.recipient ?? AUTHORITY_FALLBACK;
  const event = (type: CaseEvent['type'], title: string): CaseEvent => ({
    id: generateId('evt'),
    type,
    date: response.receivedAt,
    title,
    description: response.summary,
  });

  switch (response.kind) {
    case 'ontvangstbevestiging':
      return {
        ...c,
        nextAction: `${authority} heeft je bezwaar ontvangen. We wachten op de beslissing en laten het je weten.`,
        timeline: [...c.timeline, event('reactie', 'Bezwaar ontvangen door ' + authority)],
      };
    case 'uitstel':
      return {
        ...c,
        nextAction: `${authority} neemt meer tijd voor de beslissing. We houden je op de hoogte.`,
        timeline: [...c.timeline, event('reactie', 'Beslissing uitgesteld')],
      };
    case 'verzoek_om_informatie':
      return {
        ...c,
        status: 'response_received',
        nextAction: `${authority} vraagt om extra informatie. Bekijk wat er nodig is.`,
        timeline: [...c.timeline, event('reactie', authority + ' vraagt om extra informatie')],
      };
    case 'beslissing': {
      if (response.outcome === 'ongegrond') {
        return {
          ...c,
          status: 'response_received',
          outcome: 'verloren',
          nextAction: 'Je bezwaar is afgewezen. Bekijk de reactie en wat je nu nog kunt doen.',
          timeline: [...c.timeline, event('reactie', 'Bezwaar ongegrond verklaard')],
        };
      }
      const partly = response.outcome === 'deels_gegrond';
      return {
        ...c,
        status: 'resolved',
        outcome: partly ? 'deels' : 'gewonnen',
        amountSaved: response.amountSaved ?? c.amountSaved,
        nextAction: partly ? 'Je bezwaar is deels gegrond verklaard.' : 'Je bezwaar is gegrond verklaard.',
        timeline: [
          ...c.timeline,
          event('afgerond', partly ? 'Bezwaar deels gegrond verklaard' : 'Bezwaar gegrond verklaard'),
        ],
      };
    }
    default:
      return c;
  }
}

export const useCasesStore = create<CasesState>()(
  persist(
    (set) => ({
      cases: [],

      addCase: (legalCase) => set((state) => ({ cases: [legalCase, ...state.cases] })),

      patchCase: (id, patch) =>
        set((state) => ({
          cases: state.cases.map((c) => (c.id === id ? touch({ ...c, ...patch }) : c)),
        })),

      addTimelineEvent: (id, event) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === id
              ? touch({ ...c, timeline: [...c.timeline, { ...event, id: generateId('evt') }] })
              : c,
          ),
        })),

      addDocument: (id, doc) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === id ? touch({ ...c, documents: [...c.documents, doc] }) : c,
          ),
        })),

      updateDocument: (caseId, docId, patch) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === caseId
              ? touch({
                  ...c,
                  documents: c.documents.map((d) => (d.id === docId ? { ...d, ...patch } : d)),
                })
              : c,
          ),
        })),

      upsertEvidence: (caseId, evidence) =>
        set((state) => ({
          cases: state.cases.map((c) => {
            if (c.id !== caseId) return c;
            const exists = c.evidence.some((e) => e.id === evidence.id);
            return touch({
              ...c,
              evidence: exists
                ? c.evidence.map((e) => (e.id === evidence.id ? evidence : e))
                : [...c.evidence, evidence],
            });
          }),
        })),

      setAnalysis: (caseId, analysis) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === caseId ? touch({ ...c, analysis: { ...analysis, caseId } }) : c,
          ),
        })),

      setRecommendedActions: (caseId, actions) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === caseId ? touch({ ...c, recommendedActions: actions }) : c,
          ),
        })),

      selectAction: (caseId, actionId) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === caseId ? touch({ ...c, selectedActionId: actionId }) : c,
          ),
        })),

      setGeneratedDocument: (caseId, doc) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === caseId ? touch({ ...c, generatedDocument: doc, status: 'ready_to_submit' }) : c,
          ),
        })),

      approveGeneratedDocument: (caseId) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === caseId && c.generatedDocument
              ? touch({
                  ...c,
                  status: 'action_required',
                  generatedDocument: { ...c.generatedDocument, status: 'goedgekeurd' },
                  timeline: [
                    ...c.timeline,
                    {
                      id: generateId('evt'),
                      type: 'notitie',
                      date: new Date().toISOString(),
                      title: 'Bezwaar goedgekeurd',
                    },
                  ],
                  nextAction: `Verstuur je bezwaar naar ${c.generatedDocument.recipient}`,
                })
              : c,
          ),
        })),

      setStatus: (caseId, status, nextAction) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === caseId ? touch({ ...c, status, nextAction: nextAction ?? c.nextAction }) : c,
          ),
        })),

      setMandate: (caseId, mandate) =>
        set((state) => ({
          cases: state.cases.map((c) =>
            c.id === caseId
              ? touch({
                  ...c,
                  mandate,
                  timeline: [
                    ...c.timeline,
                    { id: generateId('evt'), type: 'notitie', date: mandate.signedAt, title: 'Machtiging ondertekend' },
                  ],
                })
              : c,
          ),
        })),

      revokeMandate: (caseId) =>
        set((state) => ({
          cases: state.cases.map((c) => {
            if (c.id !== caseId || !c.mandate) return c;
            const now = new Date().toISOString();
            const filingWithdrawn = Boolean(c.filingRequestedAt) && c.status === 'ready_to_submit';
            return touch({
              ...c,
              mandate: undefined,
              filingRequestedAt: undefined,
              ...(filingWithdrawn
                ? { status: 'action_required' as const, nextAction: 'Verstuur je goedgekeurde bezwaar zelf, of geef FixJeZaak opnieuw een machtiging.' }
                : {}),
              timeline: [...c.timeline, { id: generateId('evt'), type: 'notitie', date: now, title: 'Machtiging ingetrokken' }],
            });
          }),
        })),

      markFilingRequested: (caseId) =>
        set((state) => ({
          cases: state.cases.map((c) => {
            if (c.id !== caseId) return c;
            const now = new Date().toISOString();
            return touch({
              ...c,
              status: 'ready_to_submit',
              filingRequestedAt: now,
              nextAction:
                'Een jurist van FixJeZaak dient je bezwaar namens jou in. Je krijgt bericht zodra het verstuurd is.',
              timeline: [
                ...c.timeline,
                { id: generateId('evt'), type: 'notitie', date: now, title: 'Indienen door FixJeZaak aangevraagd' },
              ],
            });
          }),
        })),

      addResponses: (caseId, incoming) =>
        set((state) => ({
          cases: state.cases.map((c) => {
            if (c.id !== caseId) return c;
            const known = new Set((c.responses ?? []).map((r) => r.id));
            const fresh = incoming.filter((r) => !known.has(r.id));
            if (fresh.length === 0) return c;
            return touch(fresh.reduce(applyResponse, { ...c, responses: [...(c.responses ?? []), ...fresh] }));
          }),
        })),

      markFiledByFixJeZaak: (caseId, filing) =>
        set((state) => ({
          cases: state.cases.map((c) => {
            if (c.id !== caseId) return c;
            const by = filing.juristName ? ` door ${filing.juristName}` : '';
            return touch({
              ...c,
              status: 'waiting_response',
              generatedDocument: c.generatedDocument
                ? { ...c.generatedDocument, status: 'verzonden' }
                : c.generatedDocument,
              nextAction: `Je bezwaar is namens jou ingediend${by}. De reactie komt bij FixJeZaak binnen; we laten het je weten.`,
              timeline: [
                ...c.timeline,
                {
                  id: generateId('evt'),
                  type: 'verzonden',
                  date: filing.submittedAt,
                  title: `Bezwaar ingediend${by}`,
                  description: filing.note,
                },
                { id: generateId('evt'), type: 'notitie', date: filing.submittedAt, title: 'Wachten op reactie' },
              ],
            });
          }),
        })),

      submitCase: (caseId) =>
        set((state) => ({
          cases: state.cases.map((c) => {
            if (c.id !== caseId) return c;
            const now = new Date().toISOString();
            return touch({
              ...c,
              status: 'waiting_response',
              generatedDocument: c.generatedDocument
                ? { ...c.generatedDocument, status: 'verzonden' }
                : c.generatedDocument,
              timeline: [
                ...c.timeline,
                { id: generateId('evt'), type: 'verzonden', date: now, title: 'Bezwaar verstuurd' },
                { id: generateId('evt'), type: 'notitie', date: now, title: 'Wachten op reactie' },
              ],
              nextAction: 'Wacht op de reactie van de instantie',
            });
          }),
        })),

    }),
    {
      name: 'fixjezaak/cases',
      storage: createJSONStorage(() => AsyncStorage),
      // v1: the store no longer ships with demo cases — drop them from
      // devices that persisted them, keep everything the user created.
      version: 1,
      migrate: (persisted) => {
        const state = persisted as { cases?: LegalCase[] };
        return {
          ...state,
          cases: (state.cases ?? []).filter((c) => !DEMO_CASE_IDS.includes(c.id)),
        } as CasesState;
      },
    },
  ),
);

export function selectCaseById(cases: LegalCase[], id: string | undefined): LegalCase | undefined {
  if (!id) return undefined;
  return cases.find((c) => c.id === id);
}
