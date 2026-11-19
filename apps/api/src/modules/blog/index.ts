import type { Express } from 'express';
import type { Database } from '../../database/index.js';
import { z } from 'zod';

const id = z.coerce.number().int().positive().max(2147483647);
const fields = `p.id, p.title, p.description, p.cover_url AS "coverUrl", p.created_at AS "createdAt", p.updated_at AS "updatedAt"`;
const from = 'FROM posts p WHERE p.hidden=0';

export function mountBlog(app: Express, db: Database) {
  app.use('/api/blog', (_request, response, next) => { response.set('Cache-Control', 'no-store'); next(); });
  app.get('/api/blog', (_request, response) => {
    const posts = db.prepare(`SELECT ${fields} ${from} ORDER BY p.id DESC`).all();
    response.json({ posts });
  });
  app.get('/api/blog/:id', (request, response) => {
    const parsed = id.safeParse(request.params.id);
    if (!parsed.success) { response.status(404).json({ error: 'NOT_FOUND' }); return; }
    const post = db.prepare(`SELECT ${fields} ${from} AND p.id=?`).get(parsed.data);
    if (!post) { response.status(404).json({ error: 'NOT_FOUND' }); return; }
    response.json({ post });
  });
}
