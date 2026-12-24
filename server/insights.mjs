// The Insights pages. Astro builds the page templates; this file fills them with the articles written at /admin.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { safeLink } from './safe-link.mjs';
import { liveArticle, liveArticles, photo, photoWidth } from './store.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const SITE = 'https://jmsgroup.jp';
const read = (f) => readFileSync(DIST + f, 'utf8');
const block = (name) => new RegExp(`<!--${name}-->([\\s\\S]*?)<!--/${name}-->`);
const cardsTpl = read('tpl/cards/index.html');
const tpl = {
  home: read('index.html'), list: read('insights/index.html'), article: read('tpl/article/index.html'),
  big: cardsTpl.match(block('card:big'))[1], small: cardsTpl.match(block('card:small'))[1],
};
for (const [page, name] of [['home', 'insights:home'], ['list', 'insights:list'], ['article', 'insights:more']]) {
  if (!block(name).test(tpl[page])) throw new Error(`The built page has no ${name} block. Check the Astro template.`);
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// One pass with a replacer function, so words like __title__ typed inside an article stay plain text.
const fill = (html, values) => html.replace(/__([a-z]+)__/g, (m, k) => (Object.hasOwn(values, k) ? values[k] : m));

/* ---------- article body: the editor's document -> HTML. Only the parts listed here can ever appear. ---------- */
const MARKS = { bold: 'strong', italic: 'em', underline: 'u' };
const WRAP = { paragraph: 'p', bulletList: 'ul', orderedList: 'ol', listItem: 'li', blockquote: 'blockquote' };
export function renderBody(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 30) return '';
  if (node.type === 'text') {
    let h = esc(node.text ?? '');
    for (const m of Array.isArray(node.marks) ? node.marks : []) {
      if (Object.hasOwn(MARKS, m?.type)) h = `<${MARKS[m.type]}>${h}</${MARKS[m.type]}>`;
      const to = m?.type === 'link' && safeLink(m.attrs?.href);
      if (to) h = `<a href="${esc(to)}">${h}</a>`;
    }
    return h;
  }
  const inner = (Array.isArray(node.content) ? node.content : []).map((n) => renderBody(n, depth + 1)).join('');
  if (node.type === 'doc') return inner;
  if (node.type === 'hardBreak') return '<br>';
  if (node.type === 'horizontalRule') return '<hr>';
  if (node.type === 'heading') { const t = node.attrs?.level === 3 ? 'h3' : 'h2'; return inner && `<${t}>${inner}</${t}>`; }
  if (node.type === 'image') {
    const id = String(node.attrs?.src ?? '').match(/^\/media\/([a-f0-9]{18})\.webp$/)?.[1]; const w = id && photoWidth(id);
    return w ? `<img src="/media/${id}.webp" srcset="/media/${id}-s.webp 800w, /media/${id}.webp ${w}w" sizes="(max-width: 900px) 92vw, 720px" alt="${esc(node.attrs.alt ?? '')}" loading="lazy">` : '';
  }
  if (node.type === 'paragraph' && !inner) return '';
  return Object.hasOwn(WRAP, node.type) ? `<${WRAP[node.type]}>${inner}</${WRAP[node.type]}>` : inner;
}
export const plainText = (n) => (n?.type === 'text' ? String(n.text ?? '') : (Array.isArray(n?.content) ? n.content : []).map(plainText).join(n?.type === 'paragraph' || n?.type === 'heading' ? '' : ' '));

/* ---------- filling in the templates ---------- */
const STOCK = ['JmbBanImgOne', 'JmbBanImgTwo', 'JmbBanImgThree'].map((n) => `/images/2023/09/${n}.jpg`);
function cover(a) {
  const w = a.cover && photoWidth(a.cover);
  if (w) return { src: `/media/${a.cover}.webp`, set: `/media/${a.cover}-s.webp 800w, /media/${a.cover}.webp ${w}w` };
  const s = STOCK[a.id % STOCK.length]; // no photo chosen: one of the site's own ship photos
  const src = existsSync(`${DIST}${s}.webp`) ? s + '.webp' : s;
  return { src, set: `${src} 713w` };
}
const showDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
function values(a) {
  const c = cover(a);
  return { slug: a.slug, title: esc(a.title), summary: esc(a.summary), date: a.date, datetext: showDate(a.date), topicsuffix: a.topic ? ' · ' + esc(a.topic) : '',
    cover: c.src, coverset: c.set, coverabs: SITE + c.src };
}
const cards = (list) => list.map((a) => fill(tpl.small, values(a))).join('');
const setBlock = (html, name, fn) => html.replace(block(name), (_, inner) => fn(inner));

export const homePage = () => { const l = liveArticles().slice(0, 3); return setBlock(tpl.home, 'insights:home', (h) => (l.length ? fill(h, { cards: cards(l) }) : '')); };
export const listPage = () => {
  const [first, ...rest] = liveArticles();
  return setBlock(tpl.list, 'insights:list', (h) => (!first ? h
    : `<div class="insights-feature">${fill(tpl.big, values(first))}</div>${rest.length ? `<div class="insights-grid">${cards(rest)}</div>` : ''}`));
};
export function articlePage(a) {
  let doc; try { doc = JSON.parse(a.body); } catch { doc = null; }
  const v = values(a);
  const ld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.title, description: a.summary, datePublished: a.date, dateModified: a.updated_at,
    image: v.coverabs, mainEntityOfPage: `${SITE}/insights/${a.slug}/`, author: { '@type': 'Organization', name: 'JMS Group', url: SITE + '/' },
    publisher: { '@type': 'Organization', name: 'JMS Group (Japan Marine Group)', logo: { '@type': 'ImageObject', url: SITE + '/images/2023/05/JMSGroupLogo.png' } } };
  const more = liveArticles().filter((x) => x.id !== a.id).slice(0, 3);
  // "More insights" first: its cards use the same words as the page
  const page = setBlock(tpl.article, 'insights:more', (h) => (more.length ? h.replace('__cards__', '__morecards__') : ''));
  return fill(page, { ...v, morecards: cards(more), body: renderBody(doc), ld: JSON.stringify(ld).replace(/</g, '\\u003c'),
    mins: Math.max(1, Math.round(plainText(doc).split(/\s+/).length / 220)) });
}
const rss = () => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>JMS Group: Maritime Insights</title><link>${SITE}/insights/</link><description>Articles from JMS Group for ship owners, superintendents and engine rooms.</description>${
  liveArticles().slice(0, 30).map((a) => `<item><title>${esc(a.title)}</title><link>${SITE}/insights/${a.slug}/</link><guid>${SITE}/insights/${a.slug}/</guid><description>${esc(a.summary)}</description><pubDate>${new Date(a.date).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${
  [`<url><loc>${SITE}/insights/</loc></url>`, ...liveArticles().map((a) => `<url><loc>${SITE}/insights/${a.slug}/</loc><lastmod>${a.updated_at.slice(0, 10)}</lastmod></url>`)].join('')}</urlset>`;

/** What this file serves for a GET: { type, body, cache? }, { to } for a redirect, null for "not found", undefined for "not ours". */
export function insightsRoute(path) {
  const html = (body) => ({ type: 'text/html; charset=utf-8', body });
  if (path === '/tpl' || path.startsWith('/tpl/')) return null;
  if (path === '/' || path === '/index.html') return html(homePage());
  if (path === '/insights/' || path === '/insights/index.html') return html(listPage());
  if (path === '/insights/rss.xml') return { type: 'application/rss+xml; charset=utf-8', body: rss() };
  if (path === '/sitemap-insights.xml') return { type: 'application/xml; charset=utf-8', body: sitemap() };
  const m = path.match(/^\/insights\/([a-z0-9-]+)(\/?)$/);
  if (m) { const a = liveArticle(m[1]); return !a ? null : m[2] ? html(articlePage(a)) : { to: path + '/' }; }
  const p = path.match(/^\/media\/([a-f0-9]{18})(-s)?\.webp$/);
  if (p) { const body = photo(p[1], Boolean(p[2])); return body ? { type: 'image/webp', body, cache: 'public, max-age=31536000, immutable' } : null; }
  return undefined;
}
