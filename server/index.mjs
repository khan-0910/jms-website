// Production server (Railway). Serves the built site from dist/, the enquiry form at POST /api/enquiry,
// redirects from old WordPress addresses, and security/cache headers.
// Run after a build: npm start   (PORT is set by Railway; 3000 locally)
import http from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import sirv from 'sirv';
import enquiry from '../api/enquiry.js';
import { redirectFor } from './redirects.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const LIVE_HOST = process.env.LIVE_HOST || 'jmsgroup.jp';
const MAX_BODY = 5 * 1024 * 1024; // the 4 MB attachment plus the other fields
const notFound = readFileSync(DIST + '404.html');
// every page's address without its final slash, e.g. /about-us
const pages = new Set(readdirSync(DIST, { recursive: true }).map((f) => '/' + f.replaceAll('\\', '/'))
  .filter((f) => f.endsWith('/index.html') && f !== '/index.html').map((f) => f.slice(0, -'/index.html'.length)));

const compress = compression();
const files = sirv(DIST, {
  etag: true,
  setHeaders(res, path) {
    res.setHeader('Cache-Control', path.startsWith('/_astro/') ? 'public, max-age=31536000, immutable'
      : /^\/(images|theme)\//.test(path) ? 'public, max-age=604800' : 'no-cache');
  },
});

/* Enquiry limit: 5 per visitor per 10 minutes. Addresses stay in memory only and are dropped after the window. */
const WINDOW = 10 * 60 * 1000;
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  for (const [k, v] of hits) if (now - v.start > WINDOW) hits.delete(k);
  const h = hits.get(ip) || { start: now, n: 0 };
  h.n++; hits.set(ip, h);
  return h.n > 5;
}
const json = (res, status, error) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error })); };

function handleEnquiry(req, res) {
  if (req.method === 'POST') {
    // refuse oversized or unsized bodies before reading them
    const size = Number(req.headers['content-length']);
    if (!Number.isFinite(size)) { res.setHeader('Connection', 'close'); return json(res, 411, 'Could not read the form.'); }
    if (size > MAX_BODY) { res.setHeader('Connection', 'close'); return json(res, 413, 'The attachment is over 4 MB. Please send larger files to sales@jmsgroup.jp.'); }
    if (limited(req.headers['x-real-ip'] || req.socket.remoteAddress)) return json(res, 429, 'Too many enquiries in a short time. Please try again later or email sales@jmsgroup.jp.');
  }
  return enquiry(req, res);
}

const server = http.createServer((req, res) => {
  const host = (req.headers.host || '').split(':')[0].toLowerCase();
  const q = req.url.indexOf('?');
  const path = q < 0 ? req.url : req.url.slice(0, q);
  const query = q < 0 ? '' : req.url.slice(q);
  const go = (to) => { res.writeHead(301, { Location: to }); res.end(); };

  if (path === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // only the real domain may appear in search results, never the *.up.railway.app copy
  if (host !== LIVE_HOST) res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (path === '/api/enquiry') {
    return Promise.resolve(handleEnquiry(req, res)).catch((e) => {
      console.error('enquiry handler failed:', e.code || e.name);
      if (!res.headersSent) json(res, 500, 'Something went wrong. Please email sales@jmsgroup.jp.');
    });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }

  const to = redirectFor(path);
  if (host === 'www.' + LIVE_HOST) return go(`https://${LIVE_HOST}${to || (path.startsWith('//') ? '/' : path) + query}`);
  if (to) return go(to);
  if (pages.has(path)) return go(path + '/' + query);

  compress(req, res, () => files(req, res, () => {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : notFound);
  }));
});
server.requestTimeout = 60000;
server.listen(Number(process.env.PORT) || 3000, () => console.log(`site ready on port ${server.address().port}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 8000).unref(); });
