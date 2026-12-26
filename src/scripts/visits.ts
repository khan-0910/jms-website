// Time spent on an article, sent to our own server (server/visits.mjs). Runs after "Accept all" or "Accept necessary" on the cookie card.
// The random visit id lives in this tab's sessionStorage, so a refresh is the same visit and closing the tab forgets it.
const slug = document.querySelector<HTMLElement>('[data-article]')!.dataset.article!;
const KEY = `jms-visit:${slug}`;
let id = ''; let seconds = 0; let since = 0; let sent = -1;

const now = () => seconds + (since ? (performance.now() - since) / 1000 : 0);
const pause = () => { seconds = now(); since = 0; };
const resume = () => { if (id && !since && document.visibilityState === 'visible') since = performance.now(); };
function send() {
  const s = Math.round(now());
  if (!id || s === sent) return;
  sent = s;
  sessionStorage.setItem(KEY, JSON.stringify({ id, s }));
  navigator.sendBeacon('/api/visit', JSON.stringify({ visit: id, article: slug, seconds: s }));
}
export function start() {
  if (id || !crypto.randomUUID) return;
  try { const old = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (old) { id = old.id; seconds = old.s; } } catch { /* start fresh */ }
  id ||= crypto.randomUUID();
  resume(); send();
}
export function stop() { id = ''; seconds = since = 0; sent = -1; sessionStorage.removeItem(KEY); }

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (id) { pause(); send(); } } else resume(); });
addEventListener('pagehide', () => { if (id) { pause(); send(); } });
addEventListener('pageshow', resume);
setInterval(() => { if (since) send(); }, 30000);
