// Articles, photos, visit counts and admin sessions, all in one SQLite file (Node's built-in SQLite).
// On Railway the file lives on the service's volume, so it survives redeploys. Locally it is data/jms-site.db.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const volume = process.env.RAILWAY_VOLUME_MOUNT_PATH;
/** On Railway without a volume, anything saved would vanish at the next deploy, so /admin refuses to save. */
export const storageReady = Boolean(process.env.DATA_DIR || volume || !process.env.RAILWAY_ENVIRONMENT);
const dir = resolve(process.env.DATA_DIR || volume || (storageReady ? 'data' : join(tmpdir(), 'jms-site')));
mkdirSync(dir, { recursive: true });

const db = new DatabaseSync(join(dir, 'jms-site.db'));
db.exec(`
  PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
    topic TEXT NOT NULL DEFAULT '', cover TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '{"type":"doc","content":[]}',
    date TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0, ever_published INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS photos (id TEXT PRIMARY KEY, width INTEGER NOT NULL, large BLOB NOT NULL, small BLOB NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS visits (
    id TEXT PRIMARY KEY, article_id INTEGER NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    day TEXT NOT NULL, country TEXT NOT NULL DEFAULT '', seconds INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS visits_by_article ON visits(article_id, day);
  CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, login_key TEXT NOT NULL, expires INTEGER NOT NULL);
`);

/** Today's date in Japan. Publishing dates and visit days all use it. */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date());
const one = (sql, ...a) => db.prepare(sql).get(...a);
const all = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);

/* ---------- articles ---------- */
const LIVE = 'published = 1 AND date <= ?'; // a later date means "scheduled"
export const liveArticles = () => all(`SELECT * FROM articles WHERE ${LIVE} ORDER BY date DESC, id DESC`, today());
export const liveArticle = (slug) => one(`SELECT * FROM articles WHERE slug = ? AND ${LIVE}`, slug, today());
export const article = (id) => one('SELECT * FROM articles WHERE id = ?', id);

const slugify = (t) => t.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '')
  .replace(/[^a-z0-9]+/g, '-').slice(0, 70).replace(/^-+|-+$/g, '');
function freeSlug(title, id) {
  const root = slugify(title) || `article-${today()}`;
  for (let n = 1; ; n++) {
    const s = n === 1 ? root : `${root}-${n}`;
    const hit = one('SELECT id FROM articles WHERE slug = ?', s);
    if (!hit || hit.id === id) return s;
  }
}
/** Creates (no id) or updates an article. The web address follows the title until the first publish, then stays fixed. */
export function saveArticle(id, a) {
  const old = id ? article(id) : null;
  if (id && !old) return null;
  const slug = old?.ever_published ? old.slug : freeSlug(a.title, id);
  const pub = a.published ? 1 : 0;
  const now = new Date().toISOString();
  if (old) run('UPDATE articles SET slug=?, title=?, summary=?, topic=?, cover=?, body=?, date=?, published=?, ever_published=?, updated_at=? WHERE id=?',
    slug, a.title, a.summary, a.topic, a.cover, a.body, a.date, pub, old.ever_published || pub, now, id);
  else id = Number(run('INSERT INTO articles (slug, title, summary, topic, cover, body, date, published, ever_published, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    slug, a.title, a.summary, a.topic, a.cover, a.body, a.date, pub, pub, now).lastInsertRowid);
  return article(id);
}
/** Deletes the article, its visit counts, and photos no article uses any more (a day old, so open editors are safe). */
export function deleteArticle(id) {
  run('DELETE FROM articles WHERE id = ?', id);
  run(`DELETE FROM photos WHERE created_at < ? AND NOT EXISTS (SELECT 1 FROM articles WHERE cover = photos.id OR instr(body, photos.id) > 0)`,
    new Date(Date.now() - 864e5).toISOString());
}

/* ---------- photos ---------- */
export function addPhoto(large, small, width) {
  const id = randomBytes(9).toString('hex');
  run('INSERT INTO photos VALUES (?,?,?,?,?)', id, width, large, small, new Date().toISOString());
  return { id, width };
}
export const photoWidth = (id) => one('SELECT width FROM photos WHERE id = ?', id)?.width;
export const photo = (id, small) => { const r = one(`SELECT ${small ? 'small' : 'large'} AS data FROM photos WHERE id = ?`, id); return r && Buffer.from(r.data); };

/* ---------- visits: one row per visit, with no name, IP address or browser details ---------- */
export function recordVisit(id, articleId, country, seconds) {
  run(`INSERT INTO visits VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET seconds = max(seconds, excluded.seconds) WHERE article_id = excluded.article_id`,
    id, articleId, today(), country, seconds);
}
/** Figures for the admin page. from: first day (YYYY-MM-DD); articleId: one article, or 0 for all. */
export function visitStats(from, articleId = 0) {
  const w = 'WHERE day >= ? AND (? = 0 OR article_id = ?)'; const p = [from, articleId, articleId];
  return {
    totals: one(`SELECT count(*) AS visits, coalesce(round(avg(seconds)), 0) AS seconds, count(DISTINCT nullif(country, '')) AS countries FROM visits ${w}`, ...p),
    days: all(`SELECT day, count(*) AS visits FROM visits ${w} GROUP BY day ORDER BY day`, ...p),
    countries: all(`SELECT country, count(*) AS visits, round(avg(seconds)) AS seconds FROM visits ${w} GROUP BY country ORDER BY visits DESC, country`, ...p),
  };
}
export const articleList = (from) => all(`SELECT a.id, a.slug, a.title, a.topic, a.date, a.published, a.updated_at,
  count(v.id) AS visits, coalesce(round(avg(v.seconds)), 0) AS seconds
  FROM articles a LEFT JOIN visits v ON v.article_id = a.id AND v.day >= ? GROUP BY a.id ORDER BY a.date DESC, a.id DESC`, from);

/* ---------- admin sessions ---------- */
export const addSession = (hash, loginKey, expires) => { run('DELETE FROM sessions WHERE expires < ? OR login_key <> ?', Date.now(), loginKey); run('INSERT INTO sessions VALUES (?,?,?)', hash, loginKey, expires); };
export const hasSession = (hash, loginKey) => Boolean(one('SELECT 1 FROM sessions WHERE token_hash = ? AND login_key = ? AND expires > ?', hash, loginKey, Date.now()));
export const dropSession = (hash) => run('DELETE FROM sessions WHERE token_hash = ?', hash);

/** Writes a copy of everything except sign-in sessions to `file`. */
export function backupTo(file) {
  run('VACUUM INTO ?', file);
  const copy = new DatabaseSync(file);
  copy.exec('PRAGMA journal_mode = DELETE; PRAGMA secure_delete = ON; DELETE FROM sessions;');
  copy.close();
}
export const closeStore = () => db.close();
