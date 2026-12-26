// Consent-gated analytics, following the audit plan (Milestones 3–4):
// - Reuses the existing GA4 property (or a GTM container once one exists). Never both: GTM wins.
// - Nothing from Google loads until the visitor accepts. Consent Mode v2 defaults are set in <head>.
// - Nine events from the event spec. No form field values, names, emails or phone numbers are ever sent.
type Tags = { ga?: string; gtm?: string };
declare global { interface Window { dataLayer: unknown[]; gtag: (...a: unknown[]) => void; __jmsTags?: Tags } }

const KEY = 'jms-consent';
const tags: Tags = window.__jmsTags || {};
const live = Boolean(tags.ga || tags.gtm);
let granted = false;
const visits = document.querySelector('[data-article]') ? import('./visits.ts') : null; // our own article figures for /admin

const stored = (): 'granted' | 'denied' | null => {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && v.v === 1 ? v.analytics : null; } catch { return null; }
};
const save = (analytics: 'granted' | 'denied') => {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, analytics, ts: new Date().toISOString() })); } catch { /* private mode */ }
};

/* ---------- content group from the URL, as in the event spec ---------- */
const base = (document.querySelector<HTMLAnchorElement>('.site-header .logo')?.getAttribute('href') || '/').replace(/\/$/, '');
const path = location.pathname.slice(base.length) || '/';
const contentGroup =
  path === '/' ? 'home' : path.startsWith('/product/') ? 'product' : path.startsWith('/products') ? 'product_category'
  : path.startsWith('/our-locations') ? 'locations' : path.startsWith('/about-us') ? 'about'
  : path.startsWith('/insights') ? 'insights' : path.startsWith('/enquire') ? 'enquire' : 'other';

/* ---------- loading tags (only after consent) ---------- */
let loaded = false;
function loadTags() {
  if (loaded || !live) return;
  loaded = true;
  const s = document.createElement('script');
  s.async = true;
  if (tags.gtm) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js', content_group: contentGroup });
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`;
  } else if (tags.ga) {
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga)}`;
    window.gtag('js', new Date());
    window.gtag('config', tags.ga, { content_group: contentGroup, allow_google_signals: false, allow_ad_personalization_signals: false });
  }
  document.head.append(s);
}

/* ---------- service_view: once per page, on pages that describe something JMS supplies or does ---------- */
let viewed = false;
function serviceView() {
  if (viewed) return;
  const product = path.match(/^\/product\/([^/]+)/)?.[1];
  const service = product || (path.startsWith('/collaboration') ? 'ship-repair' : '');
  if (!service) return;
  viewed = true;
  track('service_view', { service_name: service, service_type: product ? 'product' : 'service' });
}

function setConsent(analytics: 'granted' | 'denied', persist = true) {
  granted = analytics === 'granted';
  if (persist) save(analytics);
  window.gtag('consent', 'update', { analytics_storage: analytics });
  visits?.then((v) => (granted ? v.start() : v.stop()));
  if (granted) { loadTags(); serviceView(); }
  else {
    // withdrawing consent: remove GA cookies already set on this domain
    for (const c of document.cookie.split(';')) {
      const name = c.split('=')[0].trim();
      if (/^_ga/.test(name)) document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname.replace(/^www\./, '')}`, document.cookie = `${name}=; Max-Age=0; path=/`;
    }
  }
}

/* ---------- events ---------- */
export function track(event: string, params: Record<string, string> = {}) {
  if (!granted || !live) return;
  if (tags.gtm) window.dataLayer.push({ event, ...params });
  else window.gtag('event', event, params);
}

const where = (el: Element) => (el.closest('.site-header') ? 'header' : el.closest('.menu') ? 'menu' : el.closest('.site-footer') ? 'footer' : 'body');
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.('a');
  if (!a) return;
  const href = a.getAttribute('href') || '';
  const doc = href.split(/[?#]/)[0].match(/([^/]+)\.(pdf|docx?|xlsx?|pptx?|zip)$/i);
  if (doc) track('brochure_download', { file_name: doc[1].slice(0, 80), file_type: doc[2].toLowerCase() });
  else if (href.startsWith('mailto:')) track('email_click', { mailbox: href.slice(7).split('@')[0].toLowerCase() });
  else if (href.startsWith('tel:')) track('phone_click');
  else if (/wa\.me|api\.whatsapp\.com/.test(href)) track('whatsapp_click');
  else if (/\/enquire\/?/.test(href)) track('contact_click', { cta_text: (a.textContent || '').trim().slice(0, 40), cta_location: where(a) });
});
const form = document.getElementById('enquiry');
if (form) {
  form.addEventListener('focusin', () => track('enquiry_start', { form_id: 'enquiry', form_name: 'quote' }), { once: true });
  // enquire.astro dispatches this after the server answers. Only the outcome is passed, never field values.
  window.addEventListener('jms:enquiry', (e) => {
    const d = (e as CustomEvent<{ ok: boolean; error_type?: string }>).detail;
    if (d.ok) track('enquiry_submit', { form_id: 'enquiry', form_name: 'quote' });
    else track('enquiry_error', { form_id: 'enquiry', error_type: d.error_type || 'invalid' });
  });
}

/* ---------- banner ---------- */
const banner = document.getElementById('consent');
const show = (on: boolean) => { if (!banner) return; banner.hidden = !on; if (on) banner.querySelector<HTMLButtonElement>('[data-consent="granted"]')?.focus({ preventScroll: true }); };
banner?.addEventListener('click', (e) => {
  const v = (e.target as Element).closest<HTMLElement>('[data-consent]')?.dataset.consent as 'granted' | 'denied' | undefined;
  if (!v) return;
  setConsent(v);
  show(false);
});
document.querySelectorAll('[data-cookie-settings]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); show(true); }));

const prior = stored();
if (prior) setConsent(prior, false);
else show(true);
