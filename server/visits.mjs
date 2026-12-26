// Counts visits to articles: which article, which day, which country, and how long it was open.
// The page sends this only after the visitor chooses "Accept all" or "Accept necessary" (src/scripts/visits.ts).
// The visitor's IP address is used once, in memory, to look up the country. It is never stored or logged.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Reader } from 'mmdb-lib';
import { readBody, signedIn } from './admin.mjs';
import { ipOf, limiter } from './limit.mjs';
import { liveArticle, recordVisit } from './store.mjs';

// country list by @ip-location-db (CC0), updated with the npm package
const countries = new Reader(readFileSync(fileURLToPath(import.meta.resolve('@ip-location-db/geo-whois-asn-country-mmdb/geo-whois-asn-country.mmdb'))));
const countryOf = (ip) => { try { return countries.get(ip)?.country_code || ''; } catch { return ''; } };
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|wget|python|node/i;
const flood = limiter(200, 10);

export async function visit(req, res) {
  const done = (status) => { res.writeHead(status); res.end(); };
  const ip = ipOf(req);
  if (flood.full(ip)) return done(429);
  flood.add(ip);
  let b; try { b = Object(JSON.parse(await readBody(req, 1000))); } catch { return done(400); }
  const seconds = Math.round(Number(b.seconds));
  if (!/^[a-f0-9-]{36}$/.test(b.visit) || !Number.isFinite(seconds) || seconds < 0) return done(400);
  // your own visits (signed in to /admin) and robots are not counted
  if (signedIn(req) || BOT.test(req.headers['user-agent'] || 'bot')) return done(204);
  const a = liveArticle(String(b.article));
  if (a) recordVisit(b.visit, a.id, countryOf(ip), Math.min(seconds, 1800)); // half an hour at most, so a forgotten tab doesn't skew the average
  return done(204);
}
