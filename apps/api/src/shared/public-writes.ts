import { randomBytes } from 'node:crypto';
import type { Request, RequestHandler, Response } from 'express';

export function readVisitorCookie(name: string): RequestHandler {
  return (request, response, next) => {
    const cookie = request.headers.cookie?.split(';').map(part => part.trim())
      .find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);
    if (cookie && /^[a-f0-9]{32}$/.test(cookie)) response.locals.visitorId = cookie;
    next();
  };
}

export function participationVisitor(response: Response, name: string, path: string): string {
  if (response.locals.visitorId) return response.locals.visitorId;
  const visitorId = randomBytes(16).toString('hex');
  response.cookie(name, visitorId, {
    path,
    httpOnly: true,
    sameSite: 'strict',
    maxAge: 365 * 24 * 60 * 60 * 1000,
    secure: process.env.NODE_ENV === 'production',
  });
  return visitorId;
}

export const trustedOrigin: RequestHandler = (request, response, next) => {
  const origin = request.get('origin');
  const configured = new URL(process.env.AUTH_BASE_URL ?? 'http://localhost:5173').origin;
  const additional = (process.env.AUTH_ADDITIONAL_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean);
  const loopback = process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1):5173$/.test(origin ?? '');
  if (!origin || (origin !== configured && !additional.includes(origin) && !loopback)) {
    response.status(403).json({ error: 'INVALID_ORIGIN' }); return;
  }
  next();
};

export function clientIp(request: Request) {
  return request.ip ?? request.socket.remoteAddress ?? 'unknown';
}

export function limitWrites(max: number, windowMs: number,
  identify: (request: Request, response: Response) => string = (request, response) => response.locals.visitorId ?? clientIp(request)): RequestHandler {
  const attempts = new Map<string, number[]>();
  let cleanupAt = 0;
  return (request, response, next) => {
    const now = Date.now();
    const cutoff = now - windowMs;
    if (now >= cleanupAt) {
      for (const [key, times] of attempts) if (times.at(-1)! <= cutoff) attempts.delete(key);
      cleanupAt = now + Math.min(windowMs, 60_000);
    }
    const key = identify(request, response);
    const recent = attempts.get(key) ?? [];
    while (recent.length && recent[0]! <= cutoff) recent.shift();
    if (recent.length >= max) {
      response.set('Retry-After', String(Math.ceil((recent[0]! - cutoff) / 1000)));
      response.status(429).json({ error: 'TOO_MANY_ATTEMPTS' }); return;
    }
    recent.push(now);
    attempts.set(key, recent);
    next();
  };
}
