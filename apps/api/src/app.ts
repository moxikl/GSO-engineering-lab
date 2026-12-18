import express, { type ErrorRequestHandler } from 'express';
import type { Database } from './database/index.js';
import { mountSiteAdmin } from './modules/site-admin/index.js';
import { mountIdeas } from './modules/ideas/index.js';
import { mountPublicEvents } from './modules/public-events/index.js';
import { mountBlog } from './modules/blog/index.js';
import { mountSocialPreviews } from './modules/social-preview/index.js';
import { mountOnboarding } from './modules/onboarding/index.js';

export function createApp(db: Database) {
  const app = express();
  app.disable('x-powered-by');
  // Compose exposes only the web proxy. Direct API listeners ignore forwarding headers.
  if (process.env.TRUST_WEB_PROXY === '1') app.set('trust proxy', 1);
  app.use(['/api/onboarding', '/api/admin/interests'], (_request, response, next) => { response.set('Cache-Control', 'no-store'); next(); }, express.json({ limit: '16kb' }));
  app.use('/api/admin/covers', express.json({ limit: '3mb' }));
  app.use(express.json({ limit: '128kb' }));
  const requireAdmin = mountSiteAdmin(app, db);
  mountOnboarding(app, db, requireAdmin);
  mountIdeas(app, db);
  mountPublicEvents(app, db);
  mountBlog(app, db);
  mountSocialPreviews(app, db);
  app.get('/api/sitemap', (_request, response) => {
    const rows = db.prepare(`
      SELECT '/events/' || id AS path FROM events WHERE hidden=0
      UNION ALL SELECT '/ideas/' || id FROM ideas WHERE hidden=0
      UNION ALL SELECT '/blog/' || id FROM posts WHERE hidden=0
    `).all();
    response.json(rows.map(row => row.path));
  });
  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
  const handleError: ErrorRequestHandler = (error, _request, response, _next) => {
    void _next;
    if (response.headersSent) return;
    response.status(error?.type === 'entity.too.large' ? 413 : error instanceof SyntaxError ? 400 : 503)
      .json({ error: error?.type === 'entity.too.large' ? 'PAYLOAD_TOO_LARGE' : error instanceof SyntaxError ? 'INVALID_JSON' : 'SERVICE_UNAVAILABLE' });
  };
  app.use(handleError);
  return app;
}
