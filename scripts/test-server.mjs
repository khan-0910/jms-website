// Starts the production server on a spare port and checks pages, redirects, headers, the enquiry form,
// the /admin login and editor API, article pages and visit counts.
// Nothing is emailed (dry run), and articles go to a throwaway folder with a throwaway login. Run after a build: npm test
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
const PORT = 4799; const base = `http://localhost:${PORT}`;
const DATA_DIR = mkdtempSync(join(tmpdir(), 'jms-test-')); const PASSWORD = randomBytes(12).toString('hex');
const p = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT, MAIL_DRY_RUN: '1', DATA_DIR, ADMIN_USER: 'tester', ADMIN_PASSWORD: PASSWORD }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r, x) => { p.stdout.once('data', r); p.once('exit', () => x(Error('server did not start'))); });
let bad = 0; let n = 0;
const check = (label, ok, got = '') => { n++; if (!ok) { bad++; console.log('FAIL', label, got); } };
// raw request: lets the test set Host and send odd paths that fetch() would tidy up
const raw = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((r, x) => {
  const q = http.request({ port: PORT, path, method, headers }, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => r({ status: res.statusCode, h: res.headers, body: b })); });
  q.on('error', x); if (body) q.write(body); q.end();
});
try {
  for (const u of ['/', '/products/', '/product/main-engine/', '/insights/', '/enquire/?product=PUMPS', '/sitemap-index.xml', '/insights/rss.xml', '/sitemap-insights.xml', '/admin/', '/robots.txt', '/healthz']) { const r = await raw(u); check(u, r.status === 200, r.status); }
  for (const u of ['/sitemap_index.xml', '/sitemap.xml', '/feed/', '/feed', '/shop/', '/shop', '/product-category/motors/', '/product/shaft-generator/', '/popup/get-a-quote/', '/popup/contact-us-pop/', '/slick-slides/',
    '/slick-slides/certification2/', '/slide-group/certification/', '/sample-page/', '/demohome/', '/home-script/', '/wp-content/uploads/2023/05/air-starter.jpg', '/wp-content/uploads/2023/05/JMSGroupLogo.png', '/about-us']) {
    const r = await raw(u); const t = r.h.location && await raw(r.h.location);
    check('redirect ' + u, r.status === 301 && t?.status === 200, `${r.status} ${r.h.location}`);
  }
  for (const u of ['/nope/', '/wp-content/uploads/2026/01/customer.pdf', '/wp-login.php', '//evil.example/', '//about-us', '/../package.json', '/%2e%2e/package.json', '/server/index.mjs', '/tpl/article/', '/tpl/cards/', '/insights/none/', '/media/000000000000000000.webp']) { const r = await raw(u); check('404 ' + u, r.status === 404, `${r.status} ${r.h.location || ''}`); }
  const home = await raw('/', { headers: { 'accept-encoding': 'gzip' } });
  check('compressed', home.h['content-encoding'] === 'gzip'); check('nosniff', home.h['x-content-type-options'] === 'nosniff');
  check('noindex off the live domain', /noindex/.test(home.h['x-robots-tag']));
  check('indexable on the live domain', !(await raw('/', { headers: { host: 'jmsgroup.jp' } })).h['x-robots-tag']);
  const www = await raw('/products/?country=Japan', { headers: { host: 'www.jmsgroup.jp' } }); check('www', www.h.location === 'https://jmsgroup.jp/products/?country=Japan', www.h.location);
  const asset = home && (await raw('/')).body.match(/\/_astro\/[^"]+\.css/)[0]; check('immutable assets', /immutable/.test((await raw(asset)).h['cache-control']));
  check('POST to a page', (await raw('/', { method: 'POST' })).status === 405);

  const send = async (extra = {}, file) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ name: 'Test', email: 'test@example.com', message: 'Purifier parts', started: String(Date.now() - 9000), ...extra })) fd.append(k, v);
    if (file) fd.append('file', new Blob(['x'.repeat(file)]), 'parts.pdf');
    return (await fetch(base + '/api/enquiry', { method: 'POST', body: fd })).status;
  };
  check('form: GET', (await raw('/api/enquiry')).status === 405);
  check('form: no length', (await raw('/api/enquiry', { method: 'POST', headers: { 'transfer-encoding': 'chunked', 'content-type': 'multipart/form-data; boundary=x' }, body: 'x' })).status === 411);
  const big = await raw('/api/enquiry', { method: 'POST', headers: { 'content-length': 9e6, 'content-type': 'multipart/form-data; boundary=x' } }).catch((e) => ({ status: e.code })); check('form: 9 MB', big.status === 413, big.status);
  check('form: valid', await send() === 200); check('form: with file', await send({}, 3.9e6) === 200);
  check('form: file over 4 MB', await send({}, 4.4e6) === 422); check('form: no email', await send({ email: '' }) === 422);
  await send(); check('form: 6th is limited', await send() === 429);

  /* ---------- /admin ---------- */
  let cookie = '';
  const api = async (path, method = 'GET', body, h = {}) => {
    const data = body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body);
    const r = await raw('/admin/' + path, { method, body: data, headers: { ...(data ? { 'content-length': Buffer.byteLength(data) } : {}), ...(method === 'GET' ? {} : { origin: base }), cookie, ...h } });
    let j = {}; try { j = JSON.parse(r.body); } catch { /* not JSON */ } return { ...r, j };
  };
  const para = (...content) => ({ type: 'paragraph', content }); const t = (text, ...marks) => ({ type: 'text', text, marks });
  const art = (o = {}) => ({ title: 'Purifier care & <b>checks</b>', summary: 'Sum "mary" __body__', topic: 'Machinery', cover: '', published: true, body: { type: 'doc', content: [para(t('Hello __title__ <script>alert(1)</script>'))] }, ...o });
  check('admin: page is protected', (await raw('/admin/')).h['content-security-policy']?.includes("frame-ancestors 'none'"));
  check('admin: noindex on the live domain', /noindex/.test((await raw('/admin/', { headers: { host: 'jmsgroup.jp' } })).h['x-robots-tag']));
  for (const [m, u] of [['GET', 'api/overview'], ['GET', 'api/stats'], ['GET', 'api/articles/1'], ['POST', 'api/articles'], ['PUT', 'api/articles/1'], ['DELETE', 'api/articles/1'], ['POST', 'api/photos']]) { const r = await api(u, m, m === 'GET' ? undefined : art()); check(`admin: signed out ${m} ${u}`, r.status === 401, r.status); }
  for (const u of ['backup', 'index.html']) check('admin: signed out ' + u, (await api(u)).status === 302);
  check('admin: signed out preview', (await api('preview', 'POST', art())).status === 302);
  check('admin: wrong password', (await api('api/login', 'POST', { user: 'tester', password: 'nope' })).status === 401);
  check('admin: other origin', (await api('api/login', 'POST', { user: 'tester', password: PASSWORD }, { origin: 'https://evil.example' })).status === 403);
  const inn = await api('api/login', 'POST', { user: 'Tester', password: PASSWORD }, { 'x-forwarded-proto': 'https' });
  check('admin: sign in', inn.status === 200); check('admin: cookie flags', /^__Host-jms_admin=.*Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/.test(inn.h['set-cookie']?.[0]), inn.h['set-cookie']);
  cookie = (await api('api/login', 'POST', { user: 'tester', password: PASSWORD })).h['set-cookie'][0].split(';')[0];
  check('admin: home has no article section yet', !/home-insights/.test((await raw('/')).body)); check('admin: empty list', /on its way/.test((await raw('/insights/')).body));
  check('admin: needs a title', (await api('api/articles', 'POST', art({ title: ' ' }))).status === 422); check('admin: needs a summary', (await api('api/articles', 'POST', art({ summary: '' }))).status === 422);
  check('admin: needs text', (await api('api/articles', 'POST', art({ body: { type: 'doc', content: [] } }))).status === 422); check('admin: bad date', (await api('api/articles', 'POST', art({ date: '2026-02-31' }))).status === 422);
  check('admin: other origin cannot save', (await api('api/articles', 'POST', art(), { origin: 'https://evil.example' })).status === 403);
  const jpg = await sharp({ create: { width: 2400, height: 1350, channels: 3, background: '#143d75' } }).jpeg().toBuffer();
  const pic = await api('api/photos', 'POST', jpg); check('admin: photo', /^[a-f0-9]{18}$/.test(pic.j.id) && pic.j.width === 1800, pic.body);
  check('admin: photo is served', (await raw(`/media/${pic.j.id}.webp`)).h['content-type'] === 'image/webp' && (await raw(`/media/${pic.j.id}-s.webp`)).status === 200);
  check('admin: svg refused', (await api('api/photos', 'POST', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'))).status === 422);
  const bodyDoc = { type: 'doc', content: [para(t('Hello __title__ <script>alert(1)</script>')), para(t('ours', { type: 'link', attrs: { href: 'https://jmsgroup.jp/products/' } }), t('theirs', { type: 'link', attrs: { href: 'https://splash247.com/x' } }), t('js', { type: 'link', attrs: { href: 'javascript:alert(1)' } })),
    { type: 'image', attrs: { src: `/media/${pic.j.id}.webp`, alt: 'A "pump"' } }, { type: 'image', attrs: { src: 'https://evil.example/x.png' } }, { type: 'iframe', attrs: { src: 'x' } }] };
  const a1 = await api('api/articles', 'POST', art({ cover: pic.j.id, body: bodyDoc })); check('admin: publish', a1.j.live && a1.j.slug === 'purifier-care-and-b-checks-b', a1.body);
  const page = await raw(`/insights/${a1.j.slug}/`); const prose = page.body.match(/<div class="prose">([\s\S]*?)<\/div>/)?.[1] || '';
  check('article: page', page.status === 200 && page.body.includes('<title>Purifier care &amp; &lt;b&gt;checks&lt;/b&gt; | JMS Group</title>'));
  check('article: typed code stays text', prose.includes('Hello __title__ &lt;script&gt;') && page.body.includes('Sum &quot;mary&quot; __body__'), prose);
  check('article: only our links', prose.includes('<a href="/products/">ours</a>') && prose.includes('theirs') && !/splash247|javascript:|evil|iframe/.test(prose), prose);
  check('article: photo', prose.includes(`src="/media/${pic.j.id}.webp"`) && prose.includes('alt="A &quot;pump&quot;"')); check('article: nothing left unfilled', !/__(slug|cover|coverset|date|datetext|mins|ld|cards|morecards|coverabs|topicsuffix)__/.test(page.body));
  check('article: structured data', JSON.parse(page.body.match(/<script type="application\/ld\+json">(\{[^<]*BlogPosting[^<]*)<\/script>/)[1]).headline === art().title); check('article: canonical', page.body.includes(`<link rel="canonical" href="https://jmsgroup.jp/insights/${a1.j.slug}/"`));
  check('article: no Sources box', !/class="sources"/.test(page.body)); check('article: final slash', (await raw(`/insights/${a1.j.slug}`)).h.location === `/insights/${a1.j.slug}/`);
  check('article: on the home page', (await raw('/')).body.includes(`href="/insights/${a1.j.slug}/"`)); check('article: in RSS and sitemap', (await raw('/insights/rss.xml')).body.includes(a1.j.slug) && (await raw('/sitemap-insights.xml')).body.includes(a1.j.slug));
  const a2 = await api('api/articles', 'POST', art({ title: 'Draft one', published: false })); const a3 = await api('api/articles', 'POST', art({ title: 'Later', date: '2099-01-01' }));
  check('draft and scheduled are hidden', (await raw('/insights/draft-one/')).status === 404 && (await raw('/insights/later/')).status === 404 && !/Draft one|>Later</.test((await raw('/insights/')).body), a3.body);
  for (let i = 0; i < 4; i++) await api('api/articles', 'POST', art({ title: `Older ${i}`, date: `2026-0${i + 1}-01` }));
  const listed = (await raw('/insights/')).body; check('list: keeps older articles', (listed.match(/class="icard/g) || []).length === 5); check('home: newest three', ((await raw('/')).body.match(/class="icard/g) || []).length === 3);
  const ren = await api(`api/articles/${a1.j.id}`, 'PUT', art({ title: 'New name', cover: pic.j.id })); check('address stays fixed after publishing', ren.j.slug === a1.j.slug && ren.j.title === 'New name');
  check('draft address follows the title', (await api(`api/articles/${a2.j.id}`, 'PUT', art({ title: '船の話', published: false }))).j.slug.startsWith('article-20'));
  const form = 'article=' + encodeURIComponent(JSON.stringify(art({ title: 'Peek' }))); const peek = await raw('/admin/preview', { method: 'POST', body: form, headers: { origin: base, cookie, 'content-length': Buffer.byteLength(form) } });
  check('preview shows unsaved text', peek.status === 200 && peek.body.includes('Peek | JMS Group') && !(await raw('/insights/')).body.includes('Peek'));

  /* ---------- visits ---------- */
  const uuid = '3f2b8c1e-0000-4000-8000-000000000001'; const UA = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36';
  const hit = (visit, seconds, h = {}, article = a1.j.slug) => raw('/api/visit', { method: 'POST', body: JSON.stringify({ visit, article, seconds }), headers: { 'user-agent': UA, 'x-real-ip': '133.242.0.1', ...h } });
  await hit(uuid, 0); await hit(uuid, 95); await hit(uuid, 40); await hit(uuid.replace(/1$/, '2'), 99999, { 'x-real-ip': '165.21.83.88' });
  await hit(uuid.replace(/1$/, '3'), 5, { 'user-agent': 'Googlebot/2.1' }); await hit(uuid.replace(/1$/, '4'), 5, { cookie }); await hit(uuid.replace(/1$/, '5'), 5, {}, 'later'); check('visit: bad data', (await hit('x', 5)).status === 400 && (await hit(uuid, -1)).status === 400);
  const st = (await api(`api/stats?days=30&article=${a1.j.id}`)).j; check('visits: two, with the longest time each', st.totals.visits === 2 && st.totals.seconds === Math.round((95 + 1800) / 2), JSON.stringify(st));
  check('visits: countries', st.countries.map((c) => c.country).sort().join() === 'JP,SG', JSON.stringify(st.countries)); check('visits: in the list', (await api('api/overview?days=7')).j.articles.find((x) => x.id === a1.j.id).visits === 2);
  const file = join(DATA_DIR, 'backup-check.db'); const dump = await fetch(base + '/admin/backup', { headers: { cookie } }); writeFileSync(file, Buffer.from(await dump.arrayBuffer()));
  const copy = new DatabaseSync(file); check('backup: articles in, sessions out', copy.prepare('SELECT count(*) n FROM articles').get().n === 7 && copy.prepare('SELECT count(*) n FROM sessions').get().n === 0);
  check('visits: no address stored', !JSON.stringify(copy.prepare('SELECT * FROM visits').all()).match(/133\.242|165\.21|Mozilla/)); copy.close();

  check('unpublish', (await api(`api/articles/${a1.j.id}`, 'PUT', art({ published: false }))).j.live === false && (await raw(`/insights/${a1.j.slug}/`)).status === 404);
  check('delete', (await api(`api/articles/${a1.j.id}`, 'DELETE')).status === 200 && (await api(`api/articles/${a1.j.id}`)).status === 404 && (await api('api/stats?days=30')).j.totals.visits === 0);
  await api('api/logout', 'POST'); check('sign out ends the session', (await api('api/overview')).status === 401);
  for (let i = 0; i < 5; i++) await api('api/login', 'POST', { user: 'tester', password: 'x' }, { 'x-real-ip': '9.9.9.9' });
  check('admin: sixth try is blocked, even with the right password', (await api('api/login', 'POST', { user: 'tester', password: PASSWORD }, { 'x-real-ip': '9.9.9.9' })).status === 429);
} finally { const gone = new Promise((r) => p.once('exit', r)); p.kill(); await gone; rmSync(DATA_DIR, { recursive: true, force: true }); }
console.log(bad ? `${bad} of ${n} checks failed` : `ok: all ${n} checks passed`);
process.exit(bad ? 1 : 0);
