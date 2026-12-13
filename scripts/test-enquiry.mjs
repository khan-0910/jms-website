// Local test of api/enquiry.js with a dry-run mailer (nothing is sent).
// Run: MAIL_DRY_RUN=1 node scripts/test-enquiry.mjs
import http from 'node:http';
import handler from '../api/enquiry.js';

const server = http.createServer((req, res) => handler(req, res)).listen(0);
const url = `http://localhost:${server.address().port}/api/enquiry`;
const post = async (fields, file) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (file) fd.append('file', new Blob([file.data]), file.name);
  const r = await fetch(url, { method: 'POST', body: fd });
  return [r.status, await r.json()];
};
const old = String(Date.now() - 10000);
const ok = { name: 'Test Person', email: 'test@example.com', message: 'Need purifier parts', type: 'Request a quote', product: 'PURIFIERS', started: old };
const cases = [
  ['valid, no file', ok],
  ['valid + pdf', ok, { name: 'parts.pdf', data: 'x'.repeat(1000) }],
  ['missing email', { ...ok, email: '' }],
  ['bad file type', ok, { name: 'run.exe', data: 'x' }],
  ['file over 4 MB', ok, { name: 'big.pdf', data: 'x'.repeat(4.2 * 1024 * 1024) }],
  ['honeypot filled (silently dropped)', { ...ok, website: 'spam' }],
  ['submitted too fast (silently dropped)', { ...ok, started: String(Date.now()) }],
];
for (const [label, f, file] of cases) console.log(label.padEnd(40), ...(await post(f, file)));
console.log('GET'.padEnd(40), (await fetch(url)).status);
server.close();
