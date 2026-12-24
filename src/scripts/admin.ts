// The /admin page: sign in, write and publish articles, see visitor figures. Talks to server/admin.mjs.
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { safeLink } from '../../server/safe-link.mjs';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
type Child = Node | string | null | false;
/** Small element builder. Text always goes in as text, never as HTML. */
function h(tag: string, props: Record<string, any> = {}, ...kids: Child[]) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k in el && k !== 'style') (el as any)[k] = v; else el.setAttribute(k, v);
  el.append(...kids.filter((x): x is Node | string => Boolean(x) || x === ''));
  return el;
}
const num = (n: number) => n.toLocaleString('en-GB');
const day = (d: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(d).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
const time = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`);
const names = new Intl.DisplayNames('en', { type: 'region' });
const country = (c: string) => { try { return c ? names.of(c)! : 'Unknown'; } catch { return c; } };

/* ---------- server calls; an expired session shows the sign-in form over the page, so no writing is lost ---------- */
async function api(path: string, method = 'GET', body?: unknown): Promise<any> {
  const raw = body instanceof Blob;
  let r: Response;
  try { r = await fetch('/admin/api/' + path, { method, headers: body && !raw ? { 'Content-Type': 'application/json' } : {}, body: raw ? (body as Blob) : body ? JSON.stringify(body) : undefined }); }
  catch { throw new Error('No connection to the site. Please try again.'); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { showLogin(); throw new Error('You were signed out. Sign in and try again.'); }
  if (!r.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

/* ---------- sign in ---------- */
const login = $('#login'); const loginForm = $<HTMLFormElement>('#login form');
function showLogin() { login.hidden = false; login.classList.toggle('over', !$('#app').hidden); loginForm.user.focus(); }
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#login .a-error'); const btn = $<HTMLButtonElement>('#login button');
  btn.disabled = true; err.hidden = true;
  try {
    await api('login', 'POST', { user: loginForm.user.value, password: loginForm.password.value });
    loginForm.reset(); login.hidden = true;
    if ($('#app').hidden) await open(); // otherwise carry on where they were
  } catch (x) { err.textContent = (x as Error).message; err.hidden = false; }
  btn.disabled = false;
});
$('#logout').addEventListener('click', async () => { if (!(await leaveOk())) return; dirty = false; await api('logout', 'POST'); location.href = '/admin/'; });

/* ---------- small dialog, used for links, photo descriptions and confirmations ---------- */
const dlg = $<HTMLDialogElement>('#ask');
function ask(o: { title: string; text?: string; label?: string; value?: string; list?: string; ok?: string }): Promise<string | null> {
  const input = dlg.querySelector('input')!; const label = dlg.querySelector('label')!; const p = dlg.querySelector('p')!;
  dlg.querySelector('h2')!.textContent = o.title;
  p.textContent = o.text || ''; p.hidden = !o.text;
  label.hidden = !o.label; label.querySelector('span')!.textContent = o.label || '';
  input.value = o.value || ''; if (o.list) input.setAttribute('list', o.list); else input.removeAttribute('list');
  dlg.querySelector('button')!.textContent = o.ok || 'OK';
  dlg.returnValue = ''; dlg.showModal();
  return new Promise((done) => dlg.addEventListener('close', () => done(dlg.returnValue === 'ok' ? input.value.trim() : null), { once: true }));
}

/* ---------- views ---------- */
let last = '#articles'; let returning = false;
const leaveOk = async () => !dirty || (await ask({ title: 'Leave without saving?', text: 'Your latest changes to this article will be lost.', ok: 'Leave' })) !== null;
async function route() {
  if (returning) { returning = false; return; }
  const hash = location.hash || '#articles';
  if (dirty && !(await leaveOk())) { if (location.hash !== last) { returning = true; location.hash = last; } return; }
  dirty = false; last = hash;
  const view = hash === '#visitors' ? 'visitors' : /^#(new|edit-\d+)$/.test(hash) ? 'edit' : 'articles';
  for (const v of ['articles', 'visitors', 'edit']) $(`#v-${v}`).hidden = v !== view;
  document.querySelectorAll('.a-top nav a').forEach((a) => (a.getAttribute('href') === `#${view === 'edit' ? 'articles' : view}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  scrollTo(0, 0);
  try {
    if (view === 'articles') await showList();
    else if (view === 'visitors') await showVisitors();
    else await showEditor(hash === '#new' ? 0 : Number(hash.slice(6)));
  } catch (e) { if (!$(`#v-${view}`).hidden && view !== 'edit') $(view === 'articles' ? '#list' : '#figures').replaceChildren(h('p', { className: 'a-error' }, (e as Error).message)); else setStatus((e as Error).message, true); }
}
addEventListener('hashchange', route);
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
async function open() {
  const o = await api('overview?days=30');
  $('#storage').hidden = o.storageReady; $('#app').hidden = false;
  await route();
}

/* ---------- list of articles ---------- */
type Row = { id: number; slug: string; title: string; date: string; published: number; live: boolean; visits: number; seconds: number };
const state = (a: { live: boolean; published: number | boolean }) => (a.live ? ['On the site', 'live'] : a.published ? ['Scheduled', 'soon'] : ['Draft', '']);
const cell = (v: string, cls = '') => h('td', { className: cls }, v);
async function showList() {
  const { articles } = (await api('overview?days=30')) as { articles: Row[] };
  if (!articles.length) return $('#list').replaceChildren(h('div', { className: 'a-empty' }, h('p', {}, 'No articles yet. The newest three you publish show on the home page, and all of them stay on the Insights page.'), h('a', { className: 'a-btn', href: '#new' }, 'Write the first one')));
  $('#list').replaceChildren(h('div', { className: 'a-scroll' }, h('table', { className: 'a-table' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Title'), h('th', {}, 'Status'), h('th', {}, 'Date'), h('th', { className: 'n' }, 'Visits, 30 days'), h('th', { className: 'n' }, 'Average time'), h('th', {}, ''))),
    h('tbody', {}, ...articles.map((a) => { const [t, c] = state(a); return h('tr', {},
      h('td', {}, h('a', { href: `#edit-${a.id}` }, a.title)), h('td', {}, h('span', { className: `a-state ${c}` }, t)), cell(day(a.date)),
      cell(num(a.visits), 'n'), cell(a.visits ? time(a.seconds) : '–', 'n'), h('td', { className: 'n' }, a.live && h('a', { href: `/insights/${a.slug}/`, target: '_blank' }, 'View'))); })))));
}

/* ---------- visitor figures ---------- */
type Stats = { totals: { visits: number; seconds: number; countries: number }; days: { day: string; visits: number }[]; countries: { country: string; visits: number; seconds: number }[] };
const daysSel = $<HTMLSelectElement>('#days'); const which = $<HTMLSelectElement>('#which');
for (const s of [daysSel, which]) s.addEventListener('change', () => showVisitors().catch((e) => $('#figures').replaceChildren(h('p', { className: 'a-error' }, e.message))));
let ticket = 0;
async function showVisitors() {
  const mine = ++ticket; const box = $('#figures'); box.classList.add('busy');
  try {
    const o = await api(`overview?days=${daysSel.value}`); const pick = which.value;
    const stats: Stats = pick && pick !== '0' ? await api(`stats?days=${daysSel.value}&article=${pick}`) : o.stats;
    if (mine !== ticket) return;
    which.replaceChildren(h('option', { value: '0' }, 'All articles'), ...o.articles.map((a: Row) => h('option', { value: String(a.id) }, a.title)));
    which.value = o.articles.some((a: Row) => String(a.id) === pick) ? pick : '0';
    draw(box, stats, o.today, o.articles.filter((a: Row) => (which.value === '0' ? a.visits : String(a.id) === which.value)));
  } finally { if (mine === ticket) box.classList.remove('busy'); }
}
function draw(box: HTMLElement, s: Stats, today: string, rows: Row[]) {
  if (!s.totals.visits) return box.replaceChildren(h('div', { className: 'a-empty' }, h('p', {}, 'No visits in this period yet.')));
  const stat = (l: string, v: string) => h('div', {}, h('dt', {}, l), h('dd', {}, v));
  const most = s.countries[0].visits;
  box.replaceChildren(
    h('dl', { className: 'a-nums' }, stat('Visits', num(s.totals.visits)), stat('Average time on the article', time(s.totals.seconds)), stat('Countries', num(s.totals.countries))),
    h('div', { className: 'a-cols' }, chart(s, today),
      h('section', {}, h('h2', {}, 'Visits by country'), h('ul', { className: 'a-places' }, ...s.countries.slice(0, 8).map((c) => {
        const bar = h('i', { ariaHidden: 'true' }); bar.style.width = `${(c.visits / most) * 100}%`;
        return h('li', {}, h('span', {}, country(c.country)), h('b', {}, num(c.visits)), bar);
      })), table('All countries', ['Country', 'Visits', 'Average time'], s.countries.map((c) => [country(c.country), num(c.visits), time(c.seconds)])))),
    h('h2', {}, 'By article'),
    h('div', { className: 'a-scroll' }, h('table', { className: 'a-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Title'), h('th', { className: 'n' }, 'Visits'), h('th', { className: 'n' }, 'Average time'))),
      h('tbody', {}, ...[...rows].sort((a, b) => b.visits - a.visits).map((a) => h('tr', {}, h('td', {}, h('a', { href: `#edit-${a.id}` }, a.title)), cell(num(a.visits), 'n'), cell(time(a.seconds), 'n')))))));
}
const table = (title: string, head: string[], rows: string[][]) => h('details', {}, h('summary', {}, title), h('div', { className: 'a-scroll' }, h('table', { className: 'a-table' },
  h('thead', {}, h('tr', {}, ...head.map((t, i) => h('th', { className: i ? 'n' : '' }, t)))), h('tbody', {}, ...rows.map((r) => h('tr', {}, ...r.map((v, i) => cell(v, i ? 'n' : ''))))))));

function chart(s: Stats, today: string) {
  const at = (n: number) => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10);
  const n = daysSel.value === 'all' ? Math.max(7, Math.round((Date.parse(today) - Date.parse(s.days[0].day)) / 864e5) + 1) : Number(daysSel.value);
  const monthly = n > 92; // too many days for one column each
  const sum = new Map<string, number>();
  for (let i = n - 1; i >= 0; i--) sum.set(monthly ? at(i).slice(0, 7) : at(i), 0);
  for (const d of s.days) { const k = monthly ? d.day.slice(0, 7) : d.day; sum.set(k, (sum.get(k) || 0) + d.visits); }
  const name = (k: string) => day(monthly ? k + '-01' : k, monthly ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
  const data = [...sum]; const peak = Math.max(...sum.values());
  const mag = 10 ** Math.floor(Math.log10(peak)); const top = Math.max(2, [1, 2, 3, 4, 5, 6, 8, 10].map((m) => m * mag).find((m) => m >= peak)!);
  const tip = $('#tip');
  const line = (v: number) => { const g = h('div', { className: 'a-grid' }, h('span', {}, num(v))); g.style.bottom = `${(v / top) * 100}%`; return g; };
  const bars = data.map(([k, v]) => {
    const i = h('i'); i.style.height = `${(v / top) * 100}%`;
    const b = h('button', { type: 'button', ariaLabel: `${name(k)}: ${v} visits` }, i);
    const show = () => { const r = b.getBoundingClientRect(); tip.replaceChildren(h('b', {}, `${num(v)} ${v === 1 ? 'visit' : 'visits'}`), ` ${name(k)}`); tip.style.left = `${r.left + r.width / 2}px`; tip.style.top = `${r.bottom - (v / top) * r.height}px`; tip.hidden = false; };
    for (const e of ['pointerenter', 'focus']) b.addEventListener(e, show);
    for (const e of ['pointerleave', 'blur']) b.addEventListener(e, () => (tip.hidden = true));
    return b;
  });
  const title = monthly ? 'Visits by month' : 'Visits by day';
  return h('section', {}, h('h2', {}, title),
    h('div', { className: 'a-chart' }, line(0), line(top / 2), line(top), h('div', { className: 'a-bars' }, ...bars), h('div', { className: 'a-axis' }, h('span', {}, name(data[0][0])), h('span', {}, name(data[data.length - 1][0])))),
    table('Show as a table', [monthly ? 'Month' : 'Day', 'Visits'], data.map(([k, v]) => [name(k), num(v)])));
}

/* ---------- editor ---------- */
const form = $<HTMLFormElement>('#editor-form'); const field = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
let dirty = false; let cover = ''; let editor: Editor;
let current: { id: number; published: boolean; live: boolean; slug: string } = { id: 0, published: false, live: false, slug: '' };
function setStatus(t: string, bad = false) { const s = $('#status'); s.textContent = t; s.classList.toggle('bad', bad); }
const touched = () => { dirty = true; setStatus('Changes not saved yet'); };
const button = (id: string) => $<HTMLButtonElement>(id);

const SitePhoto = Image.extend({ parseHTML: () => [{ tag: 'img[src^="/media/"]' }] }); // pasted pictures from elsewhere are dropped
function makeEditor() {
  editor = new Editor({
    element: $('#body'),
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, codeBlock: false, code: false, strike: false,
        link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: (u) => Boolean(safeLink(u)), HTMLAttributes: { target: null, rel: null } } }),
      SitePhoto,
    ],
    editorProps: {
      attributes: { 'aria-label': 'Article text' },
      transformPastedHTML: (html) => html.replace(/<(\/?)h1\b/gi, '<$1h2').replace(/<(\/?)h[4-6]\b/gi, '<$1h3'), // the page title is the only h1
      handlePaste: (_, e) => dropPhotos(e.clipboardData), handleDrop: (_, e) => dropPhotos(e.dataTransfer),
    },
    onUpdate: () => { touched(); marks(); }, onSelectionUpdate: () => marks(),
  });
}
function dropPhotos(d: DataTransfer | null) {
  const f = [...(d?.files || [])].filter((x) => x.type.startsWith('image/'));
  if (!f.length || d?.getData('text/html')) return false; // Word also attaches a picture of the text
  for (const x of f) insertPhoto(x);
  return true;
}
async function upload(f: Blob): Promise<string> { setStatus('Adding the photo…'); const { id } = await api('photos', 'POST', f); return id; }
const pickFile = () => new Promise<File | null>((done) => { const i = $<HTMLInputElement>('#file'); i.value = ''; i.onchange = () => done(i.files?.[0] || null); i.click(); });
async function insertPhoto(f: Blob) {
  try {
    const id = await upload(f);
    const alt = await ask({ title: 'Describe the photo', text: 'A few words for Google and for people who can\u2019t see it.', label: 'Description', ok: 'Add photo' });
    if (alt === null) return touched();
    editor.chain().focus().setImage({ src: `/media/${id}.webp`, alt }).run();
  } catch (e) { setStatus((e as Error).message, true); }
}
async function editLink() {
  const now = editor.getAttributes('link').href || '';
  if (!now && editor.state.selection.empty) return setStatus('Select some words first, then press Link.', true);
  const v = await ask({ title: 'Link to', text: 'A page on this site, or an email address. Links to other websites are not used in articles.', label: 'Page or email', value: now, list: 'links' });
  if (v === null) return;
  const c = editor.chain().focus().extendMarkRange('link');
  if (!v) return void c.unsetLink().run();
  const to = safeLink(/^[^\s@/:]+@[^\s@]+$/.test(v) ? 'mailto:' + v : v);
  if (!to) return setStatus('That is not a page on this site or an email address.', true);
  c.setLink({ href: to }).run();
}
const tools: [string, string, () => unknown, (() => boolean)?][] = [
  ['Heading', 'Heading', () => editor.chain().focus().toggleHeading({ level: 2 }).run(), () => editor.isActive('heading', { level: 2 })],
  ['Subheading', 'Subheading', () => editor.chain().focus().toggleHeading({ level: 3 }).run(), () => editor.isActive('heading', { level: 3 })],
  ['Bold', 'Bold', () => editor.chain().focus().toggleBold().run(), () => editor.isActive('bold')],
  ['Italic', 'Italic', () => editor.chain().focus().toggleItalic().run(), () => editor.isActive('italic')],
  ['Bullets', 'Bullet list', () => editor.chain().focus().toggleBulletList().run(), () => editor.isActive('bulletList')],
  ['Numbers', 'Numbered list', () => editor.chain().focus().toggleOrderedList().run(), () => editor.isActive('orderedList')],
  ['Quote', 'Quote', () => editor.chain().focus().toggleBlockquote().run(), () => editor.isActive('blockquote')],
  ['Link', 'Link', editLink, () => editor.isActive('link')],
  ['Photo', 'Add a photo', async () => { const f = await pickFile(); if (f) await insertPhoto(f); }],
  ['Undo', 'Undo', () => editor.chain().focus().undo().run()],
];
const toolButtons = tools.map(([t, l, run]) => { const b = h('button', { type: 'button', title: l, ariaLabel: l }, t); b.addEventListener('mousedown', (e) => e.preventDefault()); b.addEventListener('click', () => run()); return b; });
$('#toolbar').append(...toolButtons);
const marks = () => tools.forEach(([, , , on], i) => on && toolButtons[i].setAttribute('aria-pressed', String(on())));

function showCover() {
  const p = $('#cover'); p.style.backgroundImage = cover ? `url(/media/${cover}-s.webp)` : ''; p.textContent = cover ? '' : 'No photo chosen. One of the site\u2019s ship photos is used.';
  button('#cover-add').textContent = cover ? 'Change photo' : 'Choose photo'; $('#cover-del').hidden = !cover;
}
function showButtons() {
  const later = field('date').value > today;
  button('#publish').textContent = current.published ? 'Save changes' : later ? 'Schedule' : 'Publish';
  $('#save').hidden = current.published; $('#unpublish').hidden = !current.published; $('#delete').hidden = !current.id;
}
let today = '';
async function showEditor(id: number) {
  const a = id ? await api(`articles/${id}`) : null;
  today = (await api('overview?days=7')).today;
  if (!editor) makeEditor();
  current = a || { id: 0, published: false, live: false, slug: '' };
  field('title').value = a?.title || ''; field('summary').value = a?.summary || ''; field('topic').value = a?.topic || ''; field('date').value = a?.date || today;
  cover = a?.cover || '';
  editor.commands.setContent(a?.body || '', { emitUpdate: false });
  showCover(); showButtons(); marks();
  setStatus(a ? describe() : 'New article'); dirty = false;
  if (!a) field('title').focus();
}
const describe = () => { const [t] = state(current); return current.published && !current.live ? `Scheduled for ${day(field('date').value)}` : t; };
const values = (published: boolean) => ({ id: current.id, title: field('title').value, summary: field('summary').value, topic: field('topic').value, date: field('date').value, cover, body: editor.getJSON(), published });
async function save(published: boolean, done: string) {
  const all = ['#publish', '#save', '#unpublish', '#delete'].map(button);
  all.forEach((b) => (b.disabled = true)); setStatus('Saving…');
  try {
    const v = values(published); const sent = JSON.stringify(v);
    const isNew = !current.id;
    current = await api(isNew ? 'articles' : `articles/${current.id}`, isNew ? 'POST' : 'PUT', v);
    if (isNew) { last = `#edit-${current.id}`; history.replaceState(null, '', last); }
    dirty = JSON.stringify({ ...values(published), id: v.id }) !== sent; // typed while it was saving
    showButtons();
    setStatus(dirty ? 'Changes not saved yet' : current.published && !current.live ? describe() : done);
    if (current.live && !dirty) $('#status').append(' ', h('a', { href: `/insights/${current.slug}/`, target: '_blank' }, 'View it'));
  } catch (e) { dirty = true; setStatus((e as Error).message, true); }
  all.forEach((b) => (b.disabled = false));
}
form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('input', (e) => { if ((e.target as Element).closest('#body')) return; touched(); showButtons(); });
field('title').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); field('summary').focus(); } });
$('#publish').addEventListener('click', () => save(true, current.published ? 'Saved. The site is up to date.' : 'Published.'));
$('#save').addEventListener('click', () => save(false, 'Draft saved. It is not on the site.'));
$('#unpublish').addEventListener('click', () => save(false, 'Taken off the site and kept as a draft.'));
$('#preview').addEventListener('click', () => {
  if (!field('title').value.trim()) return setStatus('Please add a title.', true);
  const f = $<HTMLFormElement>('#preview-form'); (f.elements.namedItem('article') as HTMLInputElement).value = JSON.stringify(values(false)); f.submit();
});
$('#delete').addEventListener('click', async () => {
  if ((await ask({ title: 'Delete this article?', text: 'It is removed from the site together with its visitor figures. This can\u2019t be undone.', ok: 'Delete' })) === null) return;
  try { await api(`articles/${current.id}`, 'DELETE'); dirty = false; location.hash = '#articles'; } catch (e) { setStatus((e as Error).message, true); }
});
$('#cover-add').addEventListener('click', async () => { const f = await pickFile(); if (!f) return; try { cover = await upload(f); showCover(); touched(); } catch (e) { setStatus((e as Error).message, true); } });
$('#cover-del').addEventListener('click', () => { cover = ''; showCover(); touched(); });

open().catch(() => { if (login.hidden) showLogin(); });
