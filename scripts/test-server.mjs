// Starts the production server on a spare port and checks pages, redirects, headers and the enquiry form.
// Nothing is emailed (dry run). Run after a build: npm test
import { spawn } from 'node:child_process';
import http from 'node:http';
const PORT = 4799; const base = `http://localhost:${PORT}`;
const p = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, PORT, MAIL_DRY_RUN: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((r, x) => { p.stdout.once('data', r); p.once('exit', () => x(Error('server did not start'))); });
let bad = 0; let n = 0;
const check = (label, ok, got = '') => { n++; if (!ok) { bad++; console.log('FAIL', label, got); } };
// raw request: lets the test set Host and send odd paths that fetch() would tidy up
const raw = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((r, x) => {
  const q = http.request({ port: PORT, path, method, headers }, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => r({ status: res.statusCode, h: res.headers, body: b })); });
  q.on('error', x); if (body) q.write(body); q.end();
});
try {
  for (const u of ['/', '/products/', '/product/main-engine/', '/insights/', '/enquire/?product=PUMPS', '/sitemap-index.xml', '/insights/rss.xml', '/robots.txt', '/healthz']) { const r = await raw(u); check(u, r.status === 200, r.status); }
  for (const u of ['/sitemap_index.xml', '/sitemap.xml', '/feed/', '/feed', '/shop/', '/shop', '/product-category/motors/', '/product/shaft-generator/', '/popup/get-a-quote/', '/popup/contact-us-pop/', '/slick-slides/',
    '/slick-slides/certification2/', '/slide-group/certification/', '/sample-page/', '/demohome/', '/home-script/', '/wp-content/uploads/2023/05/air-starter.jpg', '/wp-content/uploads/2023/05/JMSGroupLogo.png', '/about-us']) {
    const r = await raw(u); const t = r.h.location && await raw(r.h.location);
    check('redirect ' + u, r.status === 301 && t?.status === 200, `${r.status} ${r.h.location}`);
  }
  for (const u of ['/nope/', '/wp-content/uploads/2026/01/customer.pdf', '/wp-login.php', '//evil.example/', '//about-us', '/../package.json', '/%2e%2e/package.json', '/server/index.mjs']) { const r = await raw(u); check('404 ' + u, r.status === 404, `${r.status} ${r.h.location || ''}`); }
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
} finally { p.kill(); }
console.log(bad ? `${bad} of ${n} checks failed` : `ok: all ${n} checks passed`);
process.exit(bad ? 1 : 0);
