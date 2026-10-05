import type { Express, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import type { Database } from '../../database/index.js';
import { limitWrites, trustedOrigin } from '../../shared/public-writes.js';
import { CURRENT_VERSION, revisionSchema, submissionSchema } from './contract.js';
import { diagnose, DAY, OnboardingError, OnboardingRepository, type Filter } from './repository.js';
import { metricSchema, OnboardingMetrics } from './metrics.js';

function credential(request: Request, version: string) {
  const name = `gso_onboarding_${version}`;
  const cookie = request.headers.cookie?.split(';').map(p => p.trim()).find(p => p.startsWith(`${name}=`))?.slice(name.length + 1) ?? '';
  const authorization = request.get('authorization');
  return { cookie, bearer: authorization !== undefined, secret: authorization !== undefined ? /^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization)?.[1] ?? '' : cookie };
}
function setCookie(response: Response, version: string, secret: string, expiry: number) {
  response.setHeader('Set-Cookie', `gso_onboarding_${version}=${secret}; Path=/api/onboarding; HttpOnly; SameSite=Strict; Max-Age=${secret ? Math.max(0, Math.floor((expiry - Date.now()) / 1000)) : 0}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
}
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new OnboardingError(400, 'INVALID_INPUT', parsed.error.issues.map(issue => ({ path: issue.path.filter((p): p is string => typeof p === 'string'), code: ['CHOOSE_OR_SKIP', 'OTHER_REQUIRED', 'INACTIVE_FIELD', 'HTTPS_REQUIRED', 'BROWSING_EXCLUSIVE', 'PERMISSION_REQUIRED', 'INVALID_CONTACT', 'ONE_ANSWER_REQUIRED'].includes(issue.message) ? issue.message : 'INVALID_FIELD' })));
  return parsed.data;
}
const querySchema = z.object({ version: z.literal(CURRENT_VERSION).default(CURRENT_VERSION), from: z.iso.date().optional(), to: z.iso.date().optional(), limit: z.coerce.number().int().min(1).max(100).default(25), cursor: z.string().max(200).optional(), offset: z.coerce.number().int().min(0).max(100000).default(0) }).strict();
function filters(request: Request) {
  const q = parse(querySchema, request.query);
  const to = q.to ? Date.parse(q.to) + DAY : (Math.floor(Date.now() / DAY) + 1) * DAY;
  const from = q.from ? Date.parse(q.from) : to - 180 * DAY;
  if (from >= to || to - from > 366 * DAY) throw new OnboardingError(400, 'INVALID_PERIOD');
  return { q, filter: { version: q.version, from, to } satisfies Filter };
}
export function mountOnboarding(app: Express, db: Database, requireAdmin: RequestHandler) {
  const repo = new OnboardingRepository(db);
  const metrics = new OnboardingMetrics(db);
  const endpoint = (op: Parameters<typeof diagnose>[1], handler: (req: Request, res: Response) => void): RequestHandler => (request, response) => {
    try { handler(request, response); }
    catch (error) {
      if (error instanceof OnboardingError) { if (error.code === 'MAINTENANCE_PENDING') response.set('Retry-After', '1'); response.status(error.status).json({ error: error.code, ...(error.issues ? { issues: error.issues } : {}) }); return; }
      if (diagnose(error, op, CURRENT_VERSION)) response.set('Retry-After', '1');
      response.status(503).json({ error: 'SERVICE_UNAVAILABLE' });
    }
  };
  // Each chunk yields before the next transaction. Access checks do not rely on cleanup succeeding.
  let queued = false;
  const cleanup = () => {
    if (queued) return;
    queued = true;
    setImmediate(() => {
      queued = false;
      try { const moreOwners = repo.cleanup(); const moreRuns = metrics.compact(); if (moreOwners || moreRuns) cleanup(); }
      catch (error) { diagnose(error, 'cleanup', CURRENT_VERSION); }
    }).unref();
  };
  cleanup();
  app.use(['/api/onboarding', '/api/admin/interests'], (_request, _response, next) => { cleanup(); next(); });
  app.use('/api/onboarding/:version', (request, response, next) => {
    if (request.params.version !== CURRENT_VERSION) { response.status(404).json({ error: 'UNSUPPORTED_VERSION' }); return; }
    next();
  });
  const startLimit = limitWrites(120, 60_000);
  const metricsLimit = limitWrites(3000, 60_000);
  const ownerLimit = limitWrites(60, 60_000);
  const owner: RequestHandler = (request, response, next) => {
    try {
      const c = credential(request, CURRENT_VERSION);
      const owner = repo.owner(CURRENT_VERSION, c.secret);
      response.locals.owner = owner;
      response.locals.credential = c;
      response.locals.visitorId = owner.token_hash;
      next();
    } catch (error) {
      if (error instanceof OnboardingError) response.status(401).json({ error: 'OWNER_REQUIRED' });
      else { diagnose(error, 'read', CURRENT_VERSION); response.status(503).json({ error: 'SERVICE_UNAVAILABLE' }); }
    }
  };
  app.post('/api/onboarding/:version/session', trustedOrigin, startLimit, endpoint('session', (request, response) => {
    parse(z.object({}).strict(), request.body ?? {});
    const c = credential(request, CURRENT_VERSION);
    if (c.bearer) repo.owner(CURRENT_VERSION, c.secret);
    const started = repo.start(CURRENT_VERSION, c.secret);
    if (!c.bearer || c.cookie === started.secret) setCookie(response, CURRENT_VERSION, started.secret, started.owner.expires_at);
    response.json({ context: repo.context(started.owner), secret: started.secret, expiresAt: new Date(started.owner.expires_at).toISOString(), response: repo.read(started.owner) });
  }));
  app.get('/api/onboarding/:version/response', owner, endpoint('read', (_request, response) => response.json({ response: repo.read(response.locals.owner), context: repo.context(response.locals.owner) })));
  app.post('/api/onboarding/:version/response', trustedOrigin, owner, ownerLimit, endpoint('save', (request, response) => {
    const input = parse(submissionSchema, request.body);
    const result = repo.save(response.locals.owner, input, () => metrics.finish(CURRENT_VERSION, input.runId));
    const c = response.locals.credential;
    const fresh = repo.owner(CURRENT_VERSION, c.secret);
    if (c.cookie === c.secret) setCookie(response, CURRENT_VERSION, c.secret, fresh.expires_at);
    response.json(result);
  }));
  app.delete('/api/onboarding/:version/response', trustedOrigin, owner, ownerLimit, endpoint('delete', (request, response) => {
    repo.remove(response.locals.owner, parse(revisionSchema, request.body).expectedRevision);
    const c = response.locals.credential;
    if (c.cookie === c.secret) setCookie(response, CURRENT_VERSION, '', 0);
    response.json({ deleted: true });
  }));
  app.post('/api/onboarding/:version/manage-link', trustedOrigin, owner, ownerLimit, endpoint('link', (_request, response) => {
    const secret = response.locals.credential.secret;
    response.json({ path: `/onboarding/manage/${CURRENT_VERSION}#key=${secret}` });
  }));
  app.post('/api/onboarding/:version/metrics', trustedOrigin, metricsLimit, endpoint('metrics', (request, response) => response.json(metrics.record(CURRENT_VERSION, parse(metricSchema, request.body)))));
  app.use('/api/admin/interests', requireAdmin);
  app.get('/api/admin/interests/summary', endpoint('summary', (request, response) => response.json(repo.summary(filters(request).filter))));
  app.get('/api/admin/interests/responses', endpoint('responses', (request, response) => {
    const { q, filter } = filters(request);
    let cursor;
    if (q.cursor) {
      try { cursor = parse(z.object({ updatedAt: z.number().int().min(0), id: z.uuid() }).strict(), JSON.parse(Buffer.from(q.cursor, 'base64url').toString())); }
      catch { throw new OnboardingError(400, 'INVALID_CURSOR'); }
    }
    response.json(repo.responses(filter, q.limit, cursor));
  }));
  app.get('/api/admin/interests/responses/:id/contact', endpoint('contact', (request, response) => response.json({ contact: repo.contact(parse(z.uuid(), request.params.id)) })));
  app.delete('/api/admin/interests/responses/:id', trustedOrigin, endpoint('delete', (request, response) => {
    repo.removeAdmin(parse(z.uuid(), request.params.id), parse(revisionSchema, request.body).expectedRevision);
    response.json({ deleted: true });
  }));
  app.get('/api/admin/interests/activities', endpoint('activities', (request, response) => { const { q } = filters(request); response.json(repo.activities(q.limit, q.offset)); }));
  app.get('/api/admin/interests/funnel', endpoint('funnel', (request, response) => response.json(metrics.funnel(filters(request).filter))));
}
