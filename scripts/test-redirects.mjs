// Checks vercel.json with Vercel's own route compiler: each old address must reach a page that exists in dist/.
// Run after a build: node scripts/test-redirects.mjs
import { readFileSync, existsSync } from 'node:fs';
import utils from '@vercel/routing-utils';
const { redirects } = JSON.parse(readFileSync('vercel.json', 'utf8'));
const { routes, error } = utils.getTransformedRoutes({ redirects });
if (error) { console.error(error); process.exit(1); }
const go = (u) => { for (const r of routes) { const m = r.src && u.match(new RegExp(r.src)); if (m) return r.headers.Location.replace(/\$(\d+)/g, (_, n) => m[n] ?? ''); } return null; };
const old = ['/sitemap_index.xml', '/sitemap.xml', '/feed/', '/feed', '/shop/', '/shop', '/product-category/motors/', '/product/shaft-generator/', '/popup/get-a-quote/', '/popup/contact-us-pop/',
  '/slick-slides/', '/slick-slides/certification2/', '/slide-group/certification/', '/sample-page/', '/demohome/', '/home-script/', '/wp-content/uploads/2023/05/air-starter.jpg',
  '/wp-content/uploads/2023/05/JMSGroupLogo.png'];
const stay = ['/', '/products/', '/product/main-engine/', '/enquire/', '/insights/', '/api/enquiry', '/images/2023/05/air-starter.jpg', '/sitemap-index.xml', '/wp-content/uploads/2026/01/customer.pdf'];
let bad = 0;
for (const u of old) { const t = go(u); const ok = t && existsSync('dist' + (t.endsWith('/') ? t + 'index.html' : t)); if (!ok) { bad++; console.log('FAIL', u, '->', t); } }
for (const u of stay) if (go(u)) { bad++; console.log('FAIL should not redirect', u, '->', go(u)); }
console.log(bad ? `${bad} problems` : `ok: ${old.length} old addresses redirect to real pages, ${stay.length} current ones untouched`);
process.exit(bad ? 1 : 0);
