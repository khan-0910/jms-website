// /admin: one login, the article editor's API, photos, previews, visit figures and backups.
// The login comes from the ADMIN_USER and ADMIN_PASSWORD variables; it is never stored in the code or the database.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import * as store from './store.mjs';
import { articlePage, plainText } from './insights.mjs';
import { ipOf, limiter } from './limit.mjs';

const USER = process.env.ADMIN_USER || '';
const PASS = process.env.ADMIN_PASSWORD || '';
const configured = Boolean(USER) && PASS.length >= 12;
const sha = (s) => createHash('sha256').update(s).digest();
const same = (a, b) => timingSafeEqual(sha(a), sha(b));
// ties every session to the current login: changing the password signs everyone out
const loginKey = configured ? scryptSync(`${USER}\0${PASS}`, 'jms-admin-session', 32).toString('hex') : '';
const DAYS = 14;
const failures = limiter(5, 15);

const secure = (req) => req.headers['x-forwarded-proto'] === 'https';
const cookieName = (req) => (secure(req) ? '__Host-jms_admin' : 'jms_admin');
const token = (req) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(cookieName(req) + '='))?.split('=')[1] || '';
const setCookie = (req, res, value, age) => res.setHeader('Set-Cookie', `${cookieName(req)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure(req) ? '; Secure' : ''}`);
export const signedIn = (req) => { const t = token(req); return configured && /^[\w-]{43}$/.test(t) && store.hasSession(sha(t).toString('hex'), loginKey); };

class Stop extends Error { constructor(status, message) { super(message); this.status = status; } }
const send = (res, status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
export function readBody(req, max) {
  return new Promise((ok, no) => {
    const parts = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > max) { req.removeAllListeners('data'); req.resume(); no(new Stop(413, 'That is too large.')); } else parts.push(c); });
    req.on('end', () => ok(Buffer.concat(parts))); req.on('error', no);
  });
}
const readJson = async (req, max) => { try { return Object(JSON.parse(await readBody(req, max))); } catch (e) { throw e instanceof Stop ? e : new Stop(400, 'Could not read that.'); } };

/* ---------- checking an article before it is saved ---------- */
const text = (v, max, what) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); if (s.length > max) throw new Stop(422, `${what} is too long (${max} characters at most).`); return s; };
function checked(b) {
  const a = { title: text(b.title, 160, 'The title'), summary: text(b.summary, 300, 'The summary'), topic: text(b.topic, 40, 'The topic'), cover: String(b.cover || ''), published: b.published === true, date: String(b.date || store.today()) };
  if (!a.title) throw new Stop(422, 'Please add a title.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date) || Number.isNaN(Date.parse(a.date)) || new Date(a.date).toISOString().slice(0, 10) !== a.date) throw new Stop(422, 'Please choose a valid date.');
  if (a.cover && !store.photoWidth(a.cover)) throw new Stop(422, 'The cover photo is missing. Please add it again.');
  if (b.body?.type !== 'doc') throw new Stop(422, 'Could not read the article text.');
  if (a.published && !a.summary) throw new Stop(422, 'Please add a summary before publishing. It shows on the article card.');
  if (a.published && !plainText(b.body).trim()) throw new Stop(422, 'Please write the article before publishing.');
  a.body = JSON.stringify(b.body);
  return a;
}
const forEditor = (a) => ({ ...a, published: Boolean(a.published), ever_published: Boolean(a.ever_published), body: JSON.parse(a.body), live: Boolean(a.published) && a.date <= store.today() });

async function savePhoto(req) {
  const data = await readBody(req, 15 * 1024 * 1024).catch((e) => { throw e instanceof Stop ? new Stop(413, 'That photo is over 15 MB. Please use a smaller one.') : e; });
  try {
    const img = sharp(data, { limitInputPixels: 80e6 });
    if (!['jpeg', 'png', 'webp', 'avif'].includes((await img.metadata()).format)) throw new Error('format');
    const size = (w, q) => img.clone().rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: q }).toBuffer({ resolveWithObject: true }); // also drops location data
    const [l, s] = await Promise.all([size(1800, 80), size(800, 78)]);
    return store.addPhoto(l.data, s.data, l.info.width);
  } catch { throw new Stop(422, 'That file could not be read as a photo. Please use a JPG, PNG or WebP.'); }
}

const since = (days) => { const n = Number(days); return [7, 30, 90, 365].includes(n) ? new Date(Date.parse(store.today()) - (n - 1) * 864e5).toISOString().slice(0, 10) : '0000-00-00'; };

async function handle(req, res, path, query) {
  const write = req.method !== 'GET' && req.method !== 'HEAD';
  if (write) { // only this site's own pages may send changes
    let from = ''; try { from = new URL(req.headers.origin).host; } catch { /* none */ }
    if (from !== req.headers.host) throw new Stop(403, 'This request did not come from the admin page.');
  }
  const is = (method, p) => req.method === method && path === p;

  if (is('POST', '/admin/api/login')) {
    if (!configured) throw new Stop(503, 'The login is not set up yet. Add ADMIN_USER and ADMIN_PASSWORD (12 characters or more) in Railway.');
    const ip = ipOf(req);
    if (failures.full(ip)) throw new Stop(429, 'Too many tries. Please wait 15 minutes.');
    failures.add(ip); // counted before reading, so parallel tries can't slip through
    const b = await readJson(req, 4096);
    const okUser = same(String(b.user ?? '').trim().toLowerCase(), USER.trim().toLowerCase()); const okPass = same(String(b.password ?? ''), PASS);
    if (!okUser || !okPass) throw new Stop(401, 'That login or password is not right.');
    failures.clear(ip);
    const t = randomBytes(32).toString('base64url');
    store.addSession(sha(t).toString('hex'), loginKey, Date.now() + DAYS * 864e5);
    setCookie(req, res, t, DAYS * 86400);
    return send(res, 200, { ok: true });
  }
  if (!signedIn(req)) {
    if (path.startsWith('/admin/api/')) throw new Stop(401, 'Please sign in.');
    res.writeHead(302, { Location: '/admin/' }); return res.end();
  }
  if (is('POST', '/admin/api/logout')) { store.dropSession(sha(token(req)).toString('hex')); setCookie(req, res, '', 0); return send(res, 200, { ok: true }); }
  if (is('GET', '/admin/api/overview')) {
    const from = since(query.get('days'));
    return send(res, 200, { today: store.today(), storageReady: store.storageReady, articles: store.articleList(from).map((a) => ({ ...a, live: Boolean(a.published) && a.date <= store.today() })), stats: store.visitStats(from) });
  }
  if (is('GET', '/admin/api/stats')) return send(res, 200, store.visitStats(since(query.get('days')), Number(query.get('article')) || 0));
  if (is('GET', '/admin/backup')) {
    const file = join(tmpdir(), `jms-backup-${randomBytes(6).toString('hex')}.db`);
    try {
      store.backupTo(file);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="jms-articles-${store.today()}.db"` });
      return res.end(readFileSync(file));
    } finally { rmSync(file, { force: true }); }
  }
  if (is('POST', '/admin/preview')) { // shows what is in the editor right now, without saving it
    let b; try { b = Object(JSON.parse(new URLSearchParams((await readBody(req, 2e6)).toString()).get('article'))); } catch { throw new Stop(400, 'Could not read the article.'); }
    const a = checked({ ...b, published: false });
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(articlePage({ ...a, id: Number(b.id) || 0, slug: 'preview', updated_at: new Date().toISOString() }));
  }

  if (write && !store.storageReady) throw new Stop(503, 'Storage is not connected yet, so nothing can be saved. Add a volume to this service in Railway.');
  if (is('POST', '/admin/api/photos')) return send(res, 200, await savePhoto(req));
  if (is('POST', '/admin/api/articles')) return send(res, 200, forEditor(store.saveArticle(0, checked(await readJson(req, 600000)))));
  const m = path.match(/^\/admin\/api\/articles\/(\d+)$/); const id = m && Number(m[1]);
  if (id && store.article(id)) {
    if (req.method === 'GET') return send(res, 200, forEditor(store.article(id)));
    if (req.method === 'PUT') return send(res, 200, forEditor(store.saveArticle(id, checked(await readJson(req, 600000)))));
    if (req.method === 'DELETE') { store.deleteArticle(id); return send(res, 200, { ok: true }); }
  }
  throw new Stop(404, 'Not found.');
}

/** Answers everything under /admin except the page itself, which is a static file. */
export async function admin(req, res, path, query) {
  try { await handle(req, res, path, query); } catch (e) {
    if (!(e instanceof Stop)) console.error('admin request failed:', e.code || e.name, e.message);
    if (res.headersSent) return res.end();
    if (e.status === 413) res.setHeader('Connection', 'close');
    send(res, e.status || 500, { error: e instanceof Stop ? e.message : 'Something went wrong. Please try again.' });
  }
}
