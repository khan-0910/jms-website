// Post-build step for a GitHub Pages preview, which serves the site from /<repo>/ instead of /.
// Prefixes every root-relative path in the built HTML and CSS, and adds noindex so the
// preview never competes with jmsgroup.jp in search. Usage: node scripts/pages-base.mjs jms-website
import { readdirSync, readFileSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = '/' + (process.argv[2] || '').replace(/^\/+|\/+$/g, '');
if (base === '/') { console.error('usage: node scripts/pages-base.mjs repo-name'); process.exit(1); }
const dir = fileURLToPath(new URL('../dist/', import.meta.url));

// root-relative = starts with a single "/" (not "//" protocol-relative), and not already prefixed
const p = `(?!/)(?!${base.slice(1)}/)`;
const rules = [
  [new RegExp(`((?:href|src|action|poster|data-src)=["'])/${p}`, 'g'), `$1${base}/`],
  // every entry of a srcset list
  [/srcset="[^"]*"/g, (m) => m.replace(new RegExp(`(["\\s,])/${p}`, 'g'), `$1${base}/`)],
  [new RegExp(`(url\\(["']?)/${p}`, 'g'), `$1${base}/`],
  [new RegExp(`(content=["']\\d+;\\s*url=)/${p}`, 'gi'), `$1${base}/`],
];

// articles and /admin need the server, so this static preview leaves them out
for (const d of ['tpl', 'admin']) rmSync(join(dir, d), { recursive: true, force: true });

let files = 0;
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const f = join(d, name);
    if (statSync(f).isDirectory()) { walk(f); continue; }
    if (!/\.(html|css)$/.test(name)) continue;
    let s = readFileSync(f, 'utf8');
    const before = s;
    s = s.replace(/<!--insights:home-->[\s\S]*?<!--\/insights:home-->/, '');
    for (const [re, to] of rules) s = s.replace(re, to);
    if (name.endsWith('.html') && !s.includes('name="robots"')) s = s.replace(/<head>/i, '<head><meta name="robots" content="noindex, nofollow">');
    if (s !== before) { writeFileSync(f, s); files++; }
  }
};
walk(dir);
console.log(`pages-base: prefixed ${base} in ${files} files`);
