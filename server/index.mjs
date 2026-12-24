// Production server (Railway). Serves the built site from dist/, the enquiry form at POST /api/enquiry,
// articles and their pages (insights.mjs), the /admin page (admin.mjs), visit counts (visits.mjs),
// redirects from old WordPress addresses, and security/cache headers.
// Run after a build: npm start   (PORT is set by Railway; 3000 locally)
import http from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import sirv from 'sirv';
import enquiry from '../api/enquiry.js';
import { admin } from './admin.mjs';
import { insightsRoute } from './insights.mjs';
import { ipOf, limiter } from './limit.mjs';
import { redirectFor } from './redirects.mjs';
import { closeStore, storageReady } from './store.mjs';
import { visit } from './visits.mjs';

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

const enquiries = limiter(5, 10); // per visitor per 10 minutes
const json = (res, status, error) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: false, error })); };

function handleEnquiry(req, res) {
  if (req.method === 'POST') {
    // refuse oversized or unsized bodies before reading them
    const size = Number(req.headers['content-length']);
    if (!Number.isFinite(size)) { res.setHeader('Connection', 'close'); return json(res, 411, 'Could not read the form.'); }
    if (size > MAX_BODY) { res.setHeader('Connection', 'close'); return json(res, 413, 'The attachment is over 4 MB. Please send larger files to sales@jmsgroup.jp.'); }
    if (enquiries.full(ipOf(req))) return json(res, 429, 'Too many enquiries in a short time. Please try again later or email sales@jmsgroup.jp.');
    enquiries.add(ipOf(req));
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
  if (path === '/admin' || path.startsWith('/admin/')) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    if (path === '/admin') return go('/admin/');
    if (path !== '/admin/') return void admin(req, res, path, new URLSearchParams(query));
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  }
  if (path === '/api/visit' && req.method === 'POST') {
    return void visit(req, res).catch((e) => { console.error('visit not counted:', e.code || e.name); if (!res.headersSent) { res.writeHead(500); res.end(); } });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }

  const to = redirectFor(path);
  if (host === 'www.' + LIVE_HOST) return go(`https://${LIVE_HOST}${to || (path.startsWith('//') ? '/' : path) + query}`);
  if (to) return go(to);
  if (pages.has(path)) return go(path + '/' + query);

  const missing = () => {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : notFound);
  };
  const page = insightsRoute(path);
  if (page?.to) return go(page.to + query);
  compress(req, res, () => {
    if (page === undefined) return files(req, res, missing);
    if (page === null) return missing();
    res.writeHead(200, { 'Content-Type': page.type, 'Cache-Control': page.cache || 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : page.body);
  });
});
server.requestTimeout = 60000;
if (!storageReady) console.warn('No volume attached: /admin cannot save articles.');
server.listen(Number(process.env.PORT) || 3000, () => console.log(`site ready on port ${server.address().port}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => { closeStore(); process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 8000).unref(); });
