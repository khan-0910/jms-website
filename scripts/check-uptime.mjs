// Uptime check, run by .github/workflows/uptime.yml. Exits 1 on a problem, and GitHub emails the repo owner.
// Read-only: three page loads and a TLS certificate check. Nothing is submitted.
import tls from 'node:tls';
const base = (process.env.UPTIME_URL || 'https://jmsgroup.jp').replace(/\/$/, '');
const pages = ['/', '/products/', '/our-locations/'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

await Promise.all(pages.map(async (p) => {
  let err = '';
  for (let i = 0; i < 3; i++) { // three tries, so one slow response doesn't raise an alarm
    if (i) await wait(10000);
    const t = Date.now();
    try {
      const r = await fetch(base + p, { headers: { 'User-Agent': 'uptime-check/1.0' }, signal: AbortSignal.timeout(15000) });
      const body = await r.text();
      if (r.status !== 200) err = `HTTP ${r.status}`;
      else if (!/marine/i.test(body)) err = 'page loaded without the expected content';
      else { err = ''; console.log(`ok   ${p} ${Date.now() - t} ms`); break; }
    } catch (e) { err = e.cause?.code || e.message; }
  }
  if (err) problems.push(`${base}${p}: ${err}`);
}));
const { hostname, port } = new URL(base);
const days = await new Promise((res) => {
  const s = tls.connect({ host: hostname, port: port || 443, servername: hostname, timeout: 15000 }, () => { res((new Date(s.getPeerCertificate().valid_to) - Date.now()) / 864e5); s.end(); });
  s.on('error', () => res(null)); s.on('timeout', () => { s.destroy(); res(null); });
});
if (days === null) problems.push('could not read the HTTPS certificate');
else { console.log(`ok   certificate valid for ${Math.floor(days)} days`); if (days < 10) problems.push(`HTTPS certificate expires in ${Math.floor(days)} days`); }
for (const p of problems) console.log(`::error::${p}`);
process.exit(problems.length ? 1 : 0);
