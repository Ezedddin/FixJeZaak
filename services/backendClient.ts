/**
 * Client for the FixJeZaak backend (server/) — the real agent architecture:
 * document understanding, structured extraction, deterministic rules,
 * knowledge retrieval, and a tool-using Claude agent with a human-approval
 * gate. All AI calls go through here — the app holds no API key of its own.
 *
 * Calls throw when the backend is missing or unreachable; callers catch that
 * and tell the user, never substitute made-up data.
 */

import * as FileSystem from 'expo-file-system/legacy';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export const isBackendConfigured = Boolean(BACKEND_URL);

export type BackendCaseType = 'boete' | string;

export interface BackendCaseFact {
  value: string | number;
  source: 'document' | 'user_provided' | 'ai_inference' | 'external_knowledge';
  confidence?: number;
  tier?: 'high' | 'medium' | 'low';
  needsConfirmation: boolean;
  documentId?: string;
}

export type BackendCaseFacts = Record<string, BackendCaseFact>;

export interface BackendAction {
  id: string;
  caseId: string;
  type: string;
  status: string;
  payload: {
    recipient?: string;
    paragraphs?: string[];
    usedFacts?: string[];
    usedKnowledge?: Array<{ title: string; sourceUrl: string }>;
  };
  createdAt: string;
  updatedAt: string;
}

export interface BackendDocument {
  id: string;
  caseId: string;
  filename: string;
  mimeType: string;
  extracted?: unknown;
}

export interface BackendCase {
  id: string;
  userId: string;
  caseType: string;
  status: string;
  facts?: BackendCaseFacts | null;
  ruleFlags?: unknown;
  documents?: BackendDocument[];
  actions?: BackendAction[];
}

class BackendUnavailableError extends Error {}

export class SessionExpiredError extends Error {}

// The session token is set by the auth store (which owns secure storage); this
// module only attaches it. A 401 means the session is gone server-side, so the
// store is told to sign the user out.
let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!BACKEND_URL) throw new BackendUnavailableError('EXPO_PUBLIC_BACKEND_URL ontbreekt.');

  const headers: Record<string, string> = { ...(init?.headers as Record<string, string> | undefined) };
  if (init?.body && !(init.body instanceof FormData)) headers['content-type'] = 'application/json';
  if (authToken) headers.authorization = `Bearer ${authToken}`;

  let response: Response;
  try {
    response = await fetch(`${BACKEND_URL}${path}`, { ...init, headers });
  } catch (error) {
    throw new BackendUnavailableError(`Backend niet bereikbaar: ${(error as Error).message}`);
  }

  if (response.status === 401 && authToken) {
    onUnauthorized?.();
    throw new SessionExpiredError('Je sessie is verlopen. Log opnieuw in.');
  }
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Backend-fout (${response.status}): ${text.slice(0, 300)}`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export interface BackendUser {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  createdAt: string;
}

/** Exchanges a Google ID token for a FixJeZaak session. */
async function signInWithGoogle(idToken: string): Promise<{ token: string; user: BackendUser }> {
  return request('/auth/google', { method: 'POST', body: JSON.stringify({ idToken }) });
}

async function logout(): Promise<void> {
  await request('/auth/logout', { method: 'POST' });
}

/** Permanently deletes the account and everything stored for it on the server. */
async function deleteAccount(): Promise<void> {
  await request('/auth/me', { method: 'DELETE' });
}

async function createCase(caseType: BackendCaseType): Promise<BackendCase> {
  const result = await request<{ case: BackendCase } | BackendCase>('/cases', {
    method: 'POST',
    body: JSON.stringify({ caseType }),
  });
  return 'case' in result ? result.case : result;
}

async function getCase(caseId: string): Promise<BackendCase> {
  const result = await request<{ case: BackendCase } | BackendCase>(`/cases/${caseId}`);
  return 'case' in result ? result.case : result;
}

interface SendMessageResult {
  reply: string;
  case: BackendCase;
}

async function sendMessage(caseId: string, message: string): Promise<SendMessageResult> {
  return request<SendMessageResult>(`/cases/${caseId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

interface UploadableFile {
  base64: string;
  mimeType: string;
  filename: string;
}

interface UploadDocumentResult {
  document: BackendDocument;
  analysis?: { readable: boolean; documentType: string; notes: string } | null;
  extraction?: {
    extracted?: Record<string, unknown>;
    mergedFacts?: BackendCaseFacts;
    fieldsNeedingConfirmation?: string[];
    lowConfidenceFieldsNotYetTrusted?: string[];
    error?: string;
  };
  reply?: string;
  case?: BackendCase;
  warning?: string;
}

/** Wraps a base64 payload (already read from disk by the caller) in multipart
 * FormData. RN only sends a part's content type when it is appended as a
 * { uri, name, type } object (an appended Blob arrives without its MIME type),
 * and iOS only streams such a part from a file:// URI, not a data: URI — so
 * the payload is written to the cache first. */
async function fileForm(file: UploadableFile): Promise<FormData> {
  const uri = `${FileSystem.cacheDirectory}upload-${Date.now()}-${file.filename.replace(/[^\w.-]/g, '_')}`;
  await FileSystem.writeAsStringAsync(uri, file.base64, { encoding: FileSystem.EncodingType.Base64 });
  const form = new FormData();
  form.append('file', { uri, name: file.filename, type: file.mimeType } as unknown as Blob);
  return form;
}

async function uploadDocument(caseId: string, file: UploadableFile): Promise<UploadDocumentResult> {
  const form = await fileForm(file);
  return request<UploadDocumentResult>(`/cases/${caseId}/documents`, {
    method: 'POST',
    body: form,
  });
}

async function confirmFacts(
  caseId: string,
  facts: Record<string, string | number>,
): Promise<{ facts: BackendCaseFacts; ruleFlags: BackendRuleResult[] }> {
  return request(`/cases/${caseId}/facts/confirm`, {
    method: 'POST',
    body: JSON.stringify({ facts }),
  });
}

export interface BackendRuleResult {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  field?: string;
}

export interface BackendAssessment {
  strength: 'sterk' | 'redelijk' | 'zwak' | 'onvoldoende_informatie';
  summary: string;
  inFavor: string[];
  potentialIssues: string[];
  counterArgument: string;
  advice: string;
  ruleFlags: BackendRuleResult[];
  sources: Array<{ title: string; snippet: string; sourceUrl: string; sourceName: string }>;
}

async function analyzeCase(
  caseId: string,
  input: { description?: string; hasEvidence: boolean },
): Promise<BackendAssessment> {
  return request(`/cases/${caseId}/analysis`, { method: 'POST', body: JSON.stringify(input) });
}

export type BackendLetterResult =
  | { generated: true; actionId: string; title: string; recipient: string; paragraphs: string[] }
  | { generated: false; reason: string; fields?: string[]; ruleFlags?: BackendRuleResult[] };

async function generateLetter(caseId: string): Promise<BackendLetterResult> {
  return request(`/cases/${caseId}/letter`, { method: 'POST' });
}

export interface CaseTypeInfo {
  id: string;
  label: string;
  documentHint: string;
  fields: Array<{ key: string; label: string; kind: 'text' | 'number' | 'date' }>;
  requiredFields: string[];
  recipientField: string;
  referenceField: string | null;
  deadlineField: string | null;
  letterTitle: string;
}

async function getCaseType(caseType: string): Promise<CaseTypeInfo> {
  return request(`/case-types/${caseType}`);
}

async function classifyIntake(text: string): Promise<{ category: string; title: string }> {
  return request('/intake/classify', { method: 'POST', body: JSON.stringify({ text }) });
}

export interface BackendProfessional {
  id: string;
  name: string;
  initials: string;
  role: string;
}

async function listProfessionals(): Promise<BackendProfessional[]> {
  return request('/professionals');
}

export interface BookingRequest {
  professionalId: string;
  option: '15min' | '30min' | 'volledige_review';
  name: string;
  email: string;
  phone?: string;
  question: string;
}

async function createBooking(booking: BookingRequest): Promise<{ id: string; status: string }> {
  return request('/bookings', { method: 'POST', body: JSON.stringify(booking) });
}

export type BackendContractAnalysis =
  | { readable: false; reason: string }
  | {
      readable: true;
      summary: string;
      clauses: Array<{
        title: string;
        risk: 'hoog' | 'gemiddeld' | 'laag';
        explanation: string;
        suggestion?: string | null;
      }>;
    };

async function analyzeContract(file: UploadableFile): Promise<BackendContractAnalysis> {
  const form = await fileForm(file);
  return request('/tools/contract-analysis', { method: 'POST', body: form });
}

export interface ContractDraftInput {
  contractType: string;
  ownName: string;
  counterparty: string;
  startDate: string;
  description: string;
}

async function draftContract(input: ContractDraftInput): Promise<{ title: string; paragraphs: string[] }> {
  return request('/tools/contract-draft', { method: 'POST', body: JSON.stringify(input) });
}

export interface ConversationScenario {
  situation: string;
  counterpartyRole: string;
}

async function conversationPrep(
  scenario: ConversationScenario,
): Promise<{ sections: Array<{ title: string; items: string[] }> }> {
  return request('/tools/conversation-prep', { method: 'POST', body: JSON.stringify(scenario) });
}

async function roleplayTurn(
  scenario: ConversationScenario,
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
): Promise<{ reply: string }> {
  return request('/tools/roleplay', { method: 'POST', body: JSON.stringify({ ...scenario, messages }) });
}

export interface ResponseAnalysis {
  outcome: 'toegewezen' | 'deels_toegewezen' | 'afgewezen' | 'onduidelijk';
  summary: string;
  reasons: string[];
  nextSteps: string[];
  sources?: Array<{ title: string; snippet: string; sourceUrl: string; sourceName: string }>;
}

async function uploadCaseFile<T>(caseId: string, path: 'evidence' | 'response', file: UploadableFile): Promise<T> {
  const form = await fileForm(file);
  return request<T>(`/cases/${caseId}/${path}`, { method: 'POST', body: form });
}

async function uploadEvidence(
  caseId: string,
  file: UploadableFile,
): Promise<{ readable: false } | { readable: true; documentId: string; summary: string }> {
  return uploadCaseFile(caseId, 'evidence', file);
}

async function uploadResponse(
  caseId: string,
  file: UploadableFile,
): Promise<{ readable: false } | ({ readable: true } & ResponseAnalysis)> {
  return uploadCaseFile(caseId, 'response', file);
}

async function approveAction(
  caseId: string,
  actionId: string,
  paragraphs?: string[],
): Promise<{ action: BackendAction }> {
  return request(`/cases/${caseId}/actions/${actionId}/approve`, {
    method: 'POST',
    body: JSON.stringify({ paragraphs }),
  });
}

async function rejectAction(caseId: string, actionId: string): Promise<{ action: BackendAction }> {
  return request(`/cases/${caseId}/actions/${actionId}/reject`, { method: 'POST' });
}

export const backendClient = {
  isConfigured: isBackendConfigured,
  signInWithGoogle,
  logout,
  deleteAccount,
  createCase,
  getCase,
  sendMessage,
  uploadDocument,
  confirmFacts,
  analyzeCase,
  generateLetter,
  uploadEvidence,
  uploadResponse,
  getCaseType,
  classifyIntake,
  listProfessionals,
  createBooking,
  analyzeContract,
  draftContract,
  conversationPrep,
  roleplayTurn,
  approveAction,
  rejectAction,
};
