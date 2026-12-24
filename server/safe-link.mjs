/** Links in articles may only point to this site, an email address or a phone number. Used by the editor and the server. */
export function safeLink(href) {
  const h = String(href ?? '').trim();
  if (/^(mailto:[^\s"<>]+@[^\s"<>]+|tel:\+?[\d\s()-]+)$/i.test(h)) return h;
  if (/^\/(?![/\\])[^\s"<>\\]*$/.test(h) || /^#[\w-]*$/.test(h)) return h;
  try { const u = new URL(h); return /^https?:$/.test(u.protocol) && /^(www\.)?jmsgroup\.jp$/.test(u.host) ? u.pathname + u.search + u.hash : null; } catch { return null; }
}
