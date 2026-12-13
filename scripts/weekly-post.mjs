// Writes one maritime insights post a week into src/content/insights/.
// Run by .github/workflows/weekly-insight.yml every Monday; can also be run by hand: node scripts/weekly-post.mjs
//
// 1. Reads the RSS feeds in scripts/feeds.json and keeps stories from the last 8 days.
// 2. Scores each story for relevance to JMS (machinery, spares, regulation, yards, Asia) and skips
//    grim or political news, and any story already used.
// 3. With ANTHROPIC_API_KEY set, Claude writes an original brief from the top stories, linking each source.
//    Without it, the post is a short digest: headline, a short attributed quote, and links.
// Publishers' text is never copied beyond a short quote. Every post links back to its sources.
import { readFileSync, writeFileSync, readdirSync, existsSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../src/content/insights/', import.meta.url));
const { feeds } = JSON.parse(readFileSync(new URL('./feeds.json', import.meta.url), 'utf8'));
const MODEL = process.env.BLOG_MODEL || 'claude-sonnet-5-5';
const KEY = process.env.ANTHROPIC_API_KEY || '';
const DRY = process.argv.includes('--dry');
const now = new Date();
const today = now.toISOString().slice(0, 10);

/* ---------- relevance ---------- */
const boost = [
  [/spare|parts?\b|oem|supply chain|procure/i, 4],
  [/engine|propulsion|turbocharg|crankshaft|piston|fuel injection|two-stroke|four-stroke|auxiliary|genset|generator/i, 4],
  [/retrofit|dry ?dock|drydock|repair|maintenance|overhaul|shipyard|yard|newbuild/i, 3],
  [/ballast water|bwts|scrubber|exhaust gas|sox|nox|eexi|cii|imo|marpol|regulation|class(ification)? society|dnv|abs\b|lloyd.s register|classnk|bureau veritas/i, 3],
  [/decarbon|emission|lng|ammonia|methanol|hydrogen|dual-fuel|dual fuel|biofuel|alternative fuel|energy efficien/i, 2.5],
  [/japan|korea|china|singapore|india|greece|turkey|uae|bangladesh|asia/i, 1.5],
  [/man energy|wärtsilä|wartsila|mitsubishi|yanmar|daihatsu|hyundai|samsung heavy|hanwha|kawasaki|alfa laval|everllence|winGD/i, 2.5],
  [/pump|compressor|purifier|boiler|steering|winch|crane|navigation|radar|ecdis|lifeboat|davit|valve|heat exchanger/i, 3],
  [/tanker|bulk|container ?ship|vessel|fleet|shipowner|ship manager|superintendent/i, 1],
];
const avoid = /kill|dead|death|died|dies|body|bodies|missing|war\b|attack|missile|drone strike|houthi|pirat|hijack|smuggl|drug|cocaine|arrest|lawsuit|sued|sanction|shadow fleet|seized|detain|collision|sank|sinking|capsiz|fire on|explosion|rescue|migrant|strike action|layoff|bankrupt|obituary|podcast|webinar|sponsored|press release|award|appoint/i;

const decode = (s = '') => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'").replace(/&[rl]dquo;/g, '"').replace(/&hellip;/g, '…').replace(/&[mn]dash;/g, '–')
  .replace(/\s+/g, ' ').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i')); return m ? m[1] : ''; };
const cleanUrl = (u) => { try { const x = new URL(u.trim()); for (const k of [...x.searchParams.keys()]) if (/^utm_/.test(k)) x.searchParams.delete(k); return x.href; } catch { return ''; } };
const linkOf = (xml) => cleanUrl(decode(tag(xml, 'link')) || (xml.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || '');

async function readFeed(f) {
  try {
    const r = await fetch(f.url, { headers: { 'User-Agent': 'JMSGroupInsightsBot/1.0 (+weekly headline digest; links to source)' }, signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const xml = await r.text();
    const items = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || [];
    return items.map((it) => ({
      source: f.name, weight: f.weight || 1,
      title: decode(tag(it, 'title')),
      url: linkOf(it).trim(),
      date: new Date(decode(tag(it, 'pubDate') || tag(it, 'updated') || tag(it, 'published') || tag(it, 'dc:date'))),
      text: decode(tag(it, 'description') || tag(it, 'summary') || tag(it, 'content')).replace(/The post .* appeared first on .*$/i, '').slice(0, 900),
      cats: (it.match(/<category[^>]*>([\s\S]*?)<\/category>/gi) || []).map((c) => decode(c)).join(' '),
    })).filter((x) => x.title && /^https?:\/\//.test(x.url) && !isNaN(x.date));
  } catch (e) {
    console.warn(`! ${f.name}: ${e.message}`);
    return [];
  }
}

const used = new Set();
for (const f of existsSync(dir) ? readdirSync(dir) : []) for (const m of readFileSync(dir + f, 'utf8').matchAll(/url: "?([^"\s]+)/g)) used.add(m[1]);
if (!DRY && readdirSync(dir).some((f) => f.startsWith(today))) { console.log('A post for today already exists; nothing to do.'); process.exit(0); }

const all = (await Promise.all(feeds.map(readFeed))).flat();
const fresh = all.filter((x) => now - x.date < 8 * 864e5 && x.date <= new Date(now.getTime() + 864e5) && !used.has(x.url));
const scored = fresh
  .filter((x) => !avoid.test(x.title + ' ' + x.text.slice(0, 200)))
  .map((x) => {
    const hay = `${x.title} ${x.title} ${x.cats} ${x.text}`;
    let s = 0; const hits = [];
    for (const [re, w] of boost) if (re.test(hay)) { s += w; hits.push(re.source.split('|')[0].replace(/[\\^$()?:]/g, '')); }
    s *= x.weight;
    s += Math.max(0, 2 - (now - x.date) / 864e5 / 3); // small recency bonus
    if (x.text.length < 80) s -= 2;
    return { ...x, score: s, hits };
  })
  .sort((a, b) => b.score - a.score);

// top story plus up to four more, at most two per publisher
const picks = [];
for (const x of scored) {
  if (picks.length >= 5) break;
  if (picks.filter((p) => p.source === x.source).length >= 2) continue;
  if (picks.some((p) => p.title.toLowerCase() === x.title.toLowerCase())) continue;
  picks.push(x);
}
console.log(`Read ${all.length} stories from ${feeds.length} feeds; ${fresh.length} new this week; ${scored.length} usable.`);
picks.forEach((p, i) => console.log(`${i ? '  ' : '* '}${p.score.toFixed(1)}  ${p.source}: ${p.title}`));
if (!picks.length) { console.log('No suitable stories this week; no post written.'); process.exit(0); }

/* ---------- writing ---------- */
const covers = ['/images/2023/09/JmbBanImgOne.jpg', '/theme/servicesbgimg.jpg', '/images/2023/09/JmbBanImgTwo.jpg', '/images/2023/05/enqunowsecbg.jpg', '/theme/ClientsBanImg.jpg', '/images/2023/09/JmbBanImgThree.jpg', '/theme/AboutNewBanImg.jpg', '/theme/contactbgimg.jpg', '/theme/BankerBanImgBg.jpg'];
const week = Math.floor(now.getTime() / (7 * 864e5));
const cover = covers[week % covers.length];
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 70).replace(/-$/, '');
const y = (s) => JSON.stringify(String(s)); // safe YAML scalar
const words = (s, n) => { const w = s.split(/\s+/); return w.length <= n ? s : w.slice(0, n).join(' ').replace(/[,;:.]$/, '') + '…'; };
const clip = (s, max) => (s.length <= max ? s : s.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[,;:.]$/, '') + '…');
const tagsFrom = (x) => {
  const map = [[/engine|propulsion|turbo/i, 'Machinery'], [/imo|regulation|marpol|eexi|cii|ballast|class/i, 'Regulation'], [/decarbon|emission|lng|ammonia|methanol|fuel/i, 'Decarbonisation'], [/yard|dock|repair|retrofit|newbuild/i, 'Shipyards'], [/spare|parts|supply/i, 'Spares'], [/\b(ports?|container|freight|charter|rates?)\b/i, 'Markets']];
  const t = map.filter(([re]) => re.test(x.title + ' ' + x.text)).map(([, n]) => n);
  return t.length ? t.slice(0, 3) : ['Industry'];
};

async function withClaude() {
  const brief = picks.map((p, i) => `[${i + 1}] ${p.source} — "${p.title}" (${p.date.toISOString().slice(0, 10)})\nURL: ${p.url}\nSummary from feed: ${p.text.slice(0, 600)}`).join('\n\n');
  const system = `You write the weekly "Maritime Insights" brief for JMS Group (Japan Marine Group), an ISO 9001 supplier of OEM marine spare parts, machinery and services from Japan, Korea, China and Europe, with offices across Asia, the Middle East and Europe. Readers are ship owners, technical superintendents, chief engineers and purchasers.
Rules:
- Use ONLY facts in the supplied story summaries. Do not invent numbers, names, dates or quotes. If a detail isn't in the summaries, leave it out.
- Write original prose. Do not copy sentences from the summaries; no quote longer than 12 words.
- Lead with story [1]. Mention 1–3 of the others where they add context.
- Link each story you use the first time you mention it, as a Markdown link to its URL, naming the publisher.
- Add a short section on what it means in practice for engine rooms, maintenance planning or spares supply. Keep it general and factual; do not make claims about JMS's own products, prices or stock, and do not give legal or financial advice.
- British English, plain words, no hype, no emojis. 380–520 words of body. Use 2–3 "## " subheadings. No H1.
Return only JSON: {"title": "max 70 chars, no clickbait", "description": "one sentence, max 155 chars", "tags": ["1-3 of Machinery, Regulation, Decarbonisation, Shipyards, Spares, Markets, Industry"], "used": [story numbers used], "body": "Markdown body"}`;
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 2000, system, messages: [{ role: 'user', content: `This week's stories:\n\n${brief}` }] }),
    signal: AbortSignal.timeout(120000),
  });
  if (!r.ok) throw new Error(`Claude API ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  const raw = j.content.map((c) => c.text || '').join('');
  const out = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  if (!out.title || !out.body || out.body.split(/\s+/).length < 250) throw new Error('Claude returned an incomplete post');
  // every link in the body must be one of the supplied sources
  for (const m of out.body.matchAll(/\]\((https?:[^)\s]+)\)/g)) if (!picks.some((p) => p.url === m[1])) throw new Error('Post links to a URL that was not supplied: ' + m[1]);
  const usedIdx = (out.used || [1]).map((n) => picks[n - 1]).filter(Boolean);
  return { kind: 'brief', title: out.title, description: clip(out.description || '', 155), tags: out.tags?.length ? out.tags : tagsFrom(picks[0]), sources: usedIdx.length ? usedIdx : [picks[0]], body: out.body.trim() };
}

function digest() {
  const [top, ...others] = picks;
  const quote = words(top.text, 32);
  const body = [
    `This week's pick comes from **${top.source}**: [${top.title}](${top.url}).`,
    '',
    `> ${quote}`,
    `> <cite>— ${top.source}</cite>`,
    '',
    `[Read the full story at ${top.source}](${top.url}).`,
    others.length ? '\n## Also this week\n' : '',
    ...others.slice(0, 4).map((o) => `- [${o.title}](${o.url}) — ${o.source}`),
    '',
    '*JMS Group picks one story a week from leading maritime publishers. Headlines and short quotes belong to their publishers; follow the links for the full articles.*',
  ].join('\n');
  return { kind: 'digest', title: top.title, description: clip(top.text, 155), tags: tagsFrom(top), sources: picks.slice(0, 5), body };
}

let post;
if (KEY) {
  try { post = await withClaude(); console.log('Written with ' + MODEL); }
  catch (e) { console.warn('! Claude step failed, falling back to digest: ' + e.message); post = digest(); }
} else post = digest();

const slug = `${today}-${slugify(post.title)}`;
const md = `---
title: ${y(post.title)}
description: ${y(post.description)}
date: ${today}
cover: ${y(cover)}
tags: [${post.tags.map(y).join(', ')}]
kind: ${post.kind}
sources:
${post.sources.map((s) => `  - name: ${y(s.source)}\n    title: ${y(s.title)}\n    url: ${y(s.url)}`).join('\n')}
---

${post.body}
`;
if (DRY) { console.log('\n--- dry run, not written ---\n' + md); process.exit(0); }
writeFileSync(`${dir}${slug}.md`, md);
console.log(`Wrote src/content/insights/${slug}.md`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `file=src/content/insights/${slug}.md\ntitle=${post.title.replace(/\n/g, ' ')}\n`);
