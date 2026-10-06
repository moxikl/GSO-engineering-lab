import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { sharePreview } from './share-preview.ts';

const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:3001';

export default defineConfig({
  plugins: [react(), sharePreview(apiTarget)],
  server: {
    port: 5173,
    strictPort: true,
    // ngrok assigns a new subdomain to each tunnel; only this development domain is allowed.
    // Cloudflare Tunnel forwards the public Host (gsoelab.dev) to this server, so
    // Vite's host check must not reject it (it answered 403). The Pi serves the
    // public domain, so the allowlist is opened up here.
    allowedHosts: true,
    proxy: { '/api': { target: apiTarget, xfwd: true } },
  },
  // Production serving for `vite preview` reads preview.* — the `server.proxy`
  // above is ignored there, so /api calls would 404 without this mirror.
  preview: {
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    proxy: { '/api': { target: apiTarget, xfwd: true } },
  },
});
