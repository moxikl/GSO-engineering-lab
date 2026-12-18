import { isIP } from 'node:net';
import { defineConfig, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { sharePreview } from './share-preview.ts';

const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:3001';
const tunnel = process.env.CLOUDFLARE_TUNNEL === '1';
const apiProxy: ProxyOptions = {
  target: apiTarget,
  configure(proxy) {
    proxy.on('proxyReq', (outgoing, request) => {
      // Only the loopback-bound Tunnel deployment accepts Cloudflare's client IP.
      // Always overwrite the entire chain before forwarding to the private API.
      const cfIp = request.headers['cf-connecting-ip'];
      const ip = tunnel && typeof cfIp === 'string' && isIP(cfIp) ? cfIp : request.socket.remoteAddress;
      outgoing.setHeader('X-Forwarded-For', ip ?? 'unknown');
    });
  },
};
const publicHost = tunnel ? new URL(process.env.PUBLIC_SITE_URL!).hostname : '';
const server = {
  port: 5173,
  strictPort: true,
  allowedHosts: tunnel ? [publicHost, `www.${publicHost}`] : ['.ngrok-free.app'],
  proxy: { '^/api(?:/|\\?|$)': apiProxy },
};

export default defineConfig({
  plugins: [react(), sharePreview(apiTarget)],
  server,
  preview: server,
});
