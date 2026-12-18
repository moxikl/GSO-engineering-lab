import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { pageTitle, publicPages, siteName } from './src/shared/pages.js';

type SharedContent = { title: string; description: string; updatedAt?: string };
type Next = (error?: unknown) => void;

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}

function requestOrigin(request: IncomingMessage) {
  const configured = process.env.PUBLIC_SITE_URL?.trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === 'https:' || url.protocol === 'http:') return url.origin;
    } catch { /* Fall back to the request host. */ }
  }
  const forwardedHost = request.headers['x-forwarded-host'];
  const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost)?.split(',')[0]?.trim() ?? request.headers.host;
  if (!host) return null;
  const forwardedProto = request.headers['x-forwarded-proto'];
  const protocol = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto)?.split(',')[0]?.trim() === 'https' ? 'https' : 'http';
  try { return new URL(`${protocol}://${host}`).origin; } catch { return null; }
}

function renderMetadata(html: string, content: SharedContent, path: string, origin: string, detail: boolean) {
  const title = escapeHtml(content.title);
  const plainDescription = content.description.replace(/\s+/g, ' ').trim();
  const shortDescription = Array.from(plainDescription).length > 220
    ? `${Array.from(plainDescription).slice(0, 220).join('').replace(/\s+\S*$/, '')}…`
    : plainDescription;
  const description = escapeHtml(shortDescription);
  const url = escapeHtml(origin + path);
  const version = Number.isFinite(Date.parse(content.updatedAt ?? '')) ? Date.parse(content.updatedAt!) : 0;
  const image = escapeHtml(detail ? `${origin}/api/share${path}/image.jpg?v=2-${version}` : `${origin}/covers/event-chrome.jpg`);
  const tags = [
    `<link rel="canonical" href="${url}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="GSO Engineering Lab" />',
    '<meta property="og:locale" content="de_DE" />',
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    '<meta property="og:image:type" content="image/jpeg" />',
    `<meta property="og:image:width" content="${detail ? 1200 : 1080}" />`,
    `<meta property="og:image:height" content="${detail ? 630 : 1080}" />`,
    `<meta property="og:image:alt" content="Titelbild: ${title}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${image}" />`,
  ].join('\n    ');
  return html.replace(/<title>[^<]*<\/title>/, () => `<title>${title}${detail ? ' · ' + siteName : ''}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${description}" />`)
    .replace('</head>', () => `    ${tags}\n  </head>`);
}

const securityHeaders = {
  'Strict-Transport-Security': 'max-age=31536000',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
};

function isWwwRequest(request: IncomingMessage) {
  const configured = process.env.PUBLIC_SITE_URL?.trim();
  if (!configured) return false;
  try {
    const site = new URL(configured);
    const forwardedHost = request.headers['x-forwarded-host'];
    const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost)?.split(',')[0]?.trim() ?? request.headers.host;
    return host?.replace(/:\d+$/, '').toLowerCase() === `www.${site.hostname.toLowerCase()}`;
  } catch { return false; }
}

/** Canonical apex: send www.<site> requests to the configured public origin. */
function redirectWww(request: IncomingMessage, response: ServerResponse) {
  if (!isWwwRequest(request)) return false;
  const site = new URL(process.env.PUBLIC_SITE_URL!.trim());
  const path = (request.url ?? '/').replace(/^\/index\.html(?=$|\?)/, '/');
  response.writeHead(301, { Location: site.origin + path, 'Cache-Control': 'no-cache', Vary: 'Host, X-Forwarded-Host, X-Forwarded-Proto' });
  response.end();
  return true;
}

export function sharePreview(apiTarget: string): Plugin {
  let root = '';
  let outDir = '';

  async function serve(request: IncomingMessage, response: ServerResponse, next: Next,
    template: string, transform: (path: string, html: string) => Promise<string>) {
    if (request.method !== 'GET' && request.method !== 'HEAD') { next(); return; }
    if (redirectWww(request, response)) return;
    const send = (status: number, type: string, body: string) => {
      response.statusCode = status;
      response.setHeader('Content-Type', type + '; charset=utf-8');
      response.setHeader('Cache-Control', status === 200 ? 'no-cache' : 'no-store');
      response.setHeader('Vary', 'Host, X-Forwarded-Host, X-Forwarded-Proto');
      response.end(request.method === 'HEAD' ? undefined : body);
    };
    const unavailable = () => send(503, 'text/plain', 'Temporarily unavailable');
    const origin = requestOrigin(request);
    if (!origin) return unavailable();
    const raw = request.url?.split('?')[0] ?? '/';
    const path = raw === '/index.html' ? '/' : raw.replace(/\/$/, '') || '/';
    const api = (path: string) => fetch(new URL('/api/' + path, apiTarget), { signal: AbortSignal.timeout(5000) });
    try {
      if (raw === '/robots.txt') {
        return send(200, 'text/plain', `User-agent: *\nDisallow: /admin\nDisallow: /onboarding/manage/\nSitemap: ${origin}/sitemap.xml\n`);
      }
      if (raw === '/sitemap.xml') {
        const result = await api('sitemap');
        if (!result.ok) return unavailable();
        const paths = [...publicPages.keys(), ...await result.json() as string[]];
        const urls = paths.map(item => `  <url><loc>${escapeHtml(origin + item)}</loc></url>`).join('\n');
        return send(200, 'application/xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
      }
      if (path === '/home') {
        response.setHeader('Location', '/');
        return send(301, 'text/plain', '/');
      }
      let html = await readFile(template, 'utf8');
      const match = /^\/(events|ideas|blog)\/([1-9]\d*)$/.exec(path);
      const title = pageTitle(path);
      let status = 200;
      if (match) {
        const result = await api(path.slice(1));
        if (result.status === 404) status = 404;
        else {
          if (!result.ok) return unavailable();
          const payload = await result.json() as { event?: SharedContent; idea?: SharedContent; post?: SharedContent };
          const content = payload.event ?? payload.idea ?? payload.post;
          if (typeof content?.title !== 'string' || typeof content.description !== 'string') return unavailable();
          html = renderMetadata(html, content, path, origin, true);
        }
      } else if (title && publicPages.has(path)) {
        const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? siteName;
        html = renderMetadata(html, { title, description }, path, origin, false);
      } else if (title) {
        html = html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title><meta name="robots" content="noindex" />`);
        response.setHeader('X-Robots-Tag', 'noindex');
      } else status = 404;
      if (status === 404) {
        html = html.replace(/<title>[^<]*<\/title>/, `<title>404 · Seite nicht gefunden · ${siteName}</title><meta name="robots" content="noindex" />`)
          .replace('<div id="root"></div>', '<div id="root" data-not-found><h1>404 · Diese Seite gibt es nicht.</h1><a href="/">Zur Startseite</a></div>');
      }
      return send(status, 'text/html', await transform(status === 404 ? '/404' : path, html));
    } catch { unavailable(); }
  }

  return {
    name: 'gso-social-preview',
    // Let Vite serve real assets and proxy API requests first. Never rewrite an
    // unknown path to the homepage before we can determine its status.
    config: () => ({ appType: 'mpa' }),
    configResolved(config) {
      root = config.root;
      outDir = resolve(root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (redirectWww(request, response)) return;
        next();
      });
      return () => {
        server.middlewares.use((request, response, next) => {
          void serve(request, response, next, resolve(root, 'index.html'), (path, html) => server.transformIndexHtml(path, html));
        });
      };
    },
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        for (const [name, value] of Object.entries(securityHeaders)) response.setHeader(name, value);
        if (redirectWww(request, response)) return;
        if (request.url?.split('?')[0] === '/index.html') {
          response.writeHead(301, { Location: '/' }).end();
          return;
        }
        next();
      });
      return () => {
        server.middlewares.use((request, response, next) => {
          void serve(request, response, next, resolve(outDir, 'index.html'), async (_path, html) => html);
        });
      };
    },
  };
}
