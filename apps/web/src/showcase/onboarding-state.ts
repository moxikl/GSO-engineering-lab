import { z } from 'zod';
import { confirmationSchema, CURRENT_VERSION, draftAnswersSchema, readReplySchema, sessionSchema, steps, submissionSchema, type Answers, type Step, type Submission } from '../../../api/src/modules/onboarding/contract';
import { readJSON, removeStorage, writeStorage } from '../shared/safe-storage';

const DAY = 86_400_000;
const draftSchema = z.object({ version: z.literal(CURRENT_VERSION), context: z.string().length(64), createdAt: z.number(), step: z.enum(steps), answers: draftAnswersSchema, revision: z.number().int().min(0), runId: z.uuid().optional(), runStartedAt: z.number().optional(), pending: submissionSchema.optional(), returnTo: z.string().max(250) }).strict();
export type Draft = z.infer<typeof draftSchema>;
export const draftKey = (management: boolean, context = '') => management ? `gso-onboarding:${CURRENT_VERSION}:manage:${context}` : `gso-onboarding:${CURRENT_VERSION}:cookie`;
export function readDraft(management: boolean, context: string) {
  const key = draftKey(management, context);
  const d = draftSchema.safeParse(readJSON('session', key));
  if (!d.success || d.data.context !== context || d.data.createdAt > Date.now() || d.data.createdAt + 7 * DAY <= Date.now()) { if (!d.success || d.success && d.data.context === context) removeStorage('session', key); return null; }
  return d.data;
}
export function persistDraft(management: boolean, draft: Draft) { return writeStorage('session', draftKey(management, draft.context), JSON.stringify(draft)); }
export function clearDraft(management: boolean, context: string) { removeStorage('session', draftKey(management, context)); }
export function safeReturnTo(value: unknown) { return typeof value === 'string' && /^\/(?:$|events(?:\/\d+)?(?:\?view=past)?$|ideas(?:\/(?:\d+|new))?$|blog(?:\/\d+)?$)/.test(value) ? value : '/'; }
export function stepFrom(value: string | null): Step { return steps.find(step => step === value) ?? 'topics'; }
export function skipQuestion(answers: Answers, step: Step): Answers {
  if (step === 'topics') return { ...answers, topics: { skip: true, choices: [], other: '' } };
  if (step === 'motivation') return { ...answers, motivation: { skip: true, choices: [], text: '' } };
  if (step === 'experience') return { ...answers, experience: { skip: true, level: null, wish: '', example: '', url: '' } };
  if (step === 'format') return { ...answers, format: { skip: true, choices: [] } };
  return { ...answers, contact: { name: '', channel: 'email', value: '', permission: false } };
}
export class RequestError extends Error {
  constructor(public status: number, public code: string, public retryAt = 0, public issues: { path: string[]; code: string }[] = []) { super(code); }
}
export async function onboardingRequest<T>(path: string, secret?: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api/onboarding/${CURRENT_VERSION}/${path}`, { method, headers: { ...(secret ? { Authorization: `Bearer ${secret}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000), cache: 'no-store' });
  if (!response.ok) { const body = await response.json().catch(() => ({})); throw new RequestError(response.status, typeof body.error === 'string' ? body.error : 'REQUEST_FAILED', Date.now() + Number(response.headers.get('Retry-After') ?? 0) * 1000, Array.isArray(body.issues) ? body.issues : []); }
  const value = await response.json();
  const schema = path === 'session' ? sessionSchema : path === 'response' && method === 'GET' ? readReplySchema : path === 'response' && method === 'POST' ? confirmationSchema : path === 'response' && method === 'DELETE' ? z.object({ deleted: z.literal(true) }).strict() : path === 'manage-link' ? z.object({ path: z.string().regex(/^\/onboarding\/manage\/v1#key=[A-Za-z0-9_-]{43}$/) }).strict() : null;
  return (schema ? schema.parse(value) : value) as T;
}
// Metrics deliberately omit cookies and ownership credentials.
export async function metric(runId: string, events: { type: 'show' | 'continue' | 'skip'; step: Step }[] = [], startedAt?: number) {
  try { return await fetch(`/api/onboarding/${CURRENT_VERSION}/metrics`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ runId, ...(startedAt !== undefined ? { start: true, startedAt } : {}), events }), signal: AbortSignal.timeout(5000) }).then(r => r.ok); }
  catch { return false; }
}
export function newSubmission(answers: Answers, revision: number, runId?: string): Submission { return submissionSchema.parse({ submissionId: crypto.randomUUID(), expectedRevision: revision, answers, ...(runId ? { runId } : {}) }); }
let tabSession: { secret: string; context: string } | null = null;
export function regularSession() { return tabSession; }
export function setRegularSession(value: typeof tabSession) { tabSession = value; }
