/** Visitor address from Railway's proxy, or the socket when run locally. IPv6 is cut to its /64 network. */
export const ipOf = (req) => String(req.headers['x-real-ip'] || req.socket.remoteAddress || '').replace(/^::ffff:/i, '');
const key = (ip) => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip);

/** Counts per visitor within a time window. Kept in memory only and dropped after the window. */
export function limiter(max, minutes) {
  const hits = new Map(); const ms = minutes * 60000;
  const get = (ip) => { const now = Date.now(); for (const [k, v] of hits) if (now - v.start > ms) hits.delete(k); return hits.get(key(ip)); };
  return {
    full: (ip) => (get(ip)?.n ?? 0) >= max,
    add: (ip) => { const h = get(ip) || { start: Date.now(), n: 0 }; h.n++; hits.set(key(ip), h); },
    clear: (ip) => hits.delete(key(ip)),
  };
}
