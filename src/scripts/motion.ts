// Site-wide motion: Lenis smooth scroll driven by GSAP's ticker, ScrollTrigger reveals,
// and vanilla ports of React Bits effects (SplitText, CountUp, ScrollVelocity).
// Nothing runs on a timer: every effect is triggered by scrolling or hovering, as on the live site.
// Everything respects prefers-reduced-motion; content is fully visible without JS.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import Snap from 'lenis/snap';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);
const root = document.documentElement;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $$ = <T extends Element = HTMLElement>(s: string, el: ParentNode = document) => [...el.querySelectorAll<T>(s)];

/* ---------- smooth scroll ---------- */
let lenis: Lenis | null = null;
if (!reduce) {
  lenis = new Lenis({ anchors: { offset: -90 }, stopInertiaOnNavigate: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
const scrollToY = (y: number) => (lenis ? lenis.scrollTo(y, { duration: 1.1 }) : window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' }));

/* ---------- header: transparent over the home hero, white bar everywhere else ---------- */
const header = document.querySelector<HTMLElement>('.site-header')!;
let solidAfter = 60; // the home hero raises this to the end of its pinned section
const onScroll = () => header.classList.toggle('scrolled', window.scrollY > solidAfter);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- full-screen menu ---------- */
const menu = document.getElementById('menu')!;
const openBtn = document.querySelector<HTMLButtonElement>('.menu-btn')!;
const closeBtn = menu.querySelector<HTMLButtonElement>('.close')!;
const d = (n: number) => (reduce ? 0 : n);
const menuTl = gsap.timeline({ paused: true, onReverseComplete: () => { gsap.set(menu, { visibility: 'hidden' }); } })
  .set(menu, { visibility: 'visible' })
  .to(menu, { clipPath: 'inset(0 0 0% 0)', duration: d(0.8), ease: 'expo.inOut' })
  .from($$('nav a span', menu), { yPercent: 110, duration: d(0.7), stagger: d(0.05), ease: 'expo.out' }, '-=0.3')
  .from($$('aside > *', menu), { y: 24, autoAlpha: 0, duration: d(0.6), stagger: d(0.06), ease: 'power3.out' }, '<0.1');
const setMenu = (open: boolean) => {
  root.classList.toggle('menu-open', open);
  openBtn.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-hidden', String(!open));
  menu.classList.toggle('open', open);
  if (open) { lenis?.stop(); menuTl.timeScale(1).play(); closeBtn.focus(); }
  else { lenis?.start(); menuTl.timeScale(1.6).reverse(); openBtn.focus(); }
};
openBtn.addEventListener('click', () => setMenu(true));
closeBtn.addEventListener('click', () => setMenu(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('menu-open')) setMenu(false); });

/* ---------- SplitText (React Bits port): words or chars rise out of a mask ---------- */
function split(el: HTMLElement, mode: 'words' | 'chars') {
  if (el.dataset.splitDone) return $$('.split-i', el);
  el.dataset.splitDone = '1';
  el.setAttribute('aria-label', el.textContent!.replace(/\s+/g, ' ').trim());
  const walk = (node: Node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent!.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(' '); continue; }
          const w = document.createElement('span'); w.className = 'split-w'; w.setAttribute('aria-hidden', 'true');
          for (const p of mode === 'chars' ? [...part] : [part]) { const i = document.createElement('span'); i.className = 'split-i'; i.textContent = p; w.append(i); }
          frag.append(w);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && (child as Element).tagName !== 'BR') walk(child);
    }
  };
  walk(el);
  return $$('.split-i', el);
}

/* ---------- CountUp (React Bits port) ---------- */
function countUp(el: HTMLElement) {
  const m = el.textContent!.trim().match(/^([\d.]+)(.*)$/);
  if (!m) return;
  const end = parseFloat(m[1]); const suffix = m[2]; const o = { v: 0 };
  el.textContent = '0' + suffix;
  gsap.to(o, { v: end, duration: 2.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    onUpdate: () => { el.textContent = Math.round(o.v) + suffix; } });
}

/* ---------- home hero: scroll moves through the slides (pinned on desktop) ---------- */
function hero() {
  const heroEl = document.querySelector<HTMLElement>('.hero');
  if (!heroEl) return;
  const slides = $$('.slide', heroEl);
  const dots = $$<HTMLButtonElement>('.dots button', heroEl);
  const titleOf = (s: HTMLElement) => s.querySelector<HTMLElement>('[data-split]')!;
  const restOf = (s: HTMLElement) => $$('.kicker, p, .btn', s);
  const reveal = (s: HTMLElement, delay = 0) => {
    const title = titleOf(s);
    gsap.set(title, { visibility: 'visible' });
    gsap.fromTo(split(title, 'chars'), { yPercent: 115 }, { yPercent: 0, duration: 1, stagger: 0.02, ease: 'expo.out', delay, overwrite: true });
    gsap.fromTo(restOf(s), { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.07, ease: 'power3.out', delay: delay + 0.15, overwrite: true });
  };
  const s0 = slides[0];
  if (reduce) { gsap.set(titleOf(s0), { visibility: 'visible' }); return; }
  reveal(s0, 0.15);

  const mm = gsap.matchMedia();
  // Desktop: pin the hero; each screen of scrolling brings in the next framed panel. Lenis Snap settles on a slide.
  mm.add('(min-width: 861px)', () => {
    heroEl.classList.add('pinned');
    const cards = slides.slice(1);
    let current = 0;
    let snap: Snap | null = null; let removers: (() => void)[] = [];
    gsap.set(cards, { yPercent: 104 });
    cards.forEach((c) => { split(titleOf(c), 'chars'); gsap.set(titleOf(c).querySelectorAll('.split-i'), { yPercent: 115 }); gsap.set(restOf(c), { autoAlpha: 0 }); });
    const setCurrent = (i: number) => {
      if (i === current) return;
      current = i;
      dots.forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
      if (i > 0) reveal(slides[i]);
    };
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: heroEl, pin: true, start: 'top top', end: () => '+=' + cards.length * window.innerHeight, scrub: 0.6,
        onUpdate: (self) => setCurrent(Math.round(self.progress * cards.length)),
        onRefresh: (self) => { solidAfter = self.end + window.innerHeight - 90; onScroll(); placeSnaps(self.start); },
      },
    });
    cards.forEach((c, k) => {
      const prev = slides[k];
      tl.to(c, { yPercent: 0, duration: 1 }, k)
        .to(prev.querySelector('.hcard, .txt'), { scale: 0.92, yPercent: -4, autoAlpha: 0.15, duration: 1 }, k)
        .fromTo(c.querySelector('.pic img'), { scale: 1.25 }, { scale: 1, duration: 1 }, k);
    });
    if (s0.querySelector('.scroll-cue')) tl.to(s0.querySelector('.scroll-cue'), { autoAlpha: 0, duration: 0.3 }, 0);

    // snap points: one per slide, plus the top of the next section
    function placeSnaps(start: number) {
      if (!lenis) return;
      snap ??= new Snap(lenis, { type: 'proximity', distanceThreshold: '45%', debounce: 120, duration: 0.9 });
      removers.forEach((r) => r()); removers = [];
      for (let k = 0; k <= cards.length + 1; k++) removers.push(snap.add(start + k * window.innerHeight));
    }
    const go = (k: number) => scrollToY(tl.scrollTrigger!.start + k * window.innerHeight);
    const onDot = (e: Event) => go(dots.indexOf(e.currentTarget as HTMLButtonElement));
    dots.forEach((b) => b.addEventListener('click', onDot));
    const cue = s0.querySelector<HTMLAnchorElement>('.scroll-cue');
    const onCue = (e: Event) => { e.preventDefault(); go(1); };
    cue?.addEventListener('click', onCue);

    return () => {
      heroEl.classList.remove('pinned');
      dots.forEach((b) => b.removeEventListener('click', onDot));
      cue?.removeEventListener('click', onCue);
      snap?.destroy(); snap = null;
      gsap.set([...cards, ...cards.flatMap((c) => [...restOf(c), ...$$('.split-i', c)])], { clearProps: 'all' });
      solidAfter = 60;
    };
  });
  // Phones and tablets: slides stack as normal sections and reveal as they scroll in.
  mm.add('(max-width: 860px)', () => {
    slides.slice(1).forEach((c) => {
      const title = titleOf(c);
      gsap.from(split(title, 'chars'), { yPercent: 115, duration: 1, stagger: 0.02, ease: 'expo.out', scrollTrigger: { trigger: c, start: 'top 75%' } });
      gsap.from(c.querySelector('.hcard'), { y: 60, autoAlpha: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: c, start: 'top 90%' } });
    });
  });
}

/* ---------- product wheel: propeller turns with scroll, hub shows the hovered product ---------- */
function wheel() {
  const w = document.querySelector<HTMLElement>('.wheel');
  if (!w) return;
  const hubImgs = $$<HTMLImageElement>('.hub img', w);
  const links = $$<HTMLAnchorElement>('.wheel-list a');
  let idle: gsap.core.Tween | null = null;
  const show = (k: number | null) => {
    hubImgs.forEach((im, j) => im.classList.toggle('on', j === k));
    links.forEach((a, j) => a.classList.toggle('on', j === k));
    if (idle) gsap.to(idle, { timeScale: k === null ? 1 : 6, duration: 0.6, ease: 'power2.out' });
  };
  links.forEach((a, k) => {
    a.addEventListener('mouseenter', () => show(k));
    a.addEventListener('focus', () => show(k));
    a.addEventListener('mouseleave', () => show(null));
    a.addEventListener('blur', () => show(null));
  });
  if (reduce) return;
  idle = gsap.to(w.querySelector('.prop-inner'), { rotation: 360, duration: 40, repeat: -1, ease: 'none', paused: true });
  ScrollTrigger.create({ trigger: w, start: 'top bottom', end: 'bottom top', onToggle: (s) => (s.isActive ? idle!.play() : idle!.pause()) });
  gsap.to(w.querySelector('.prop'), { rotation: 360, ease: 'none', scrollTrigger: { trigger: w, start: 'top bottom', end: 'bottom top', scrub: 1.2 } });
  gsap.from(w, { scale: 0.7, rotation: -90, autoAlpha: 0, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: w, start: 'top 80%' } });
  gsap.from($$('.wheel-list.l li'), { x: -40, autoAlpha: 0, duration: 0.7, stagger: 0.035, ease: 'power3.out', scrollTrigger: { trigger: w, start: 'top 75%' } });
  gsap.from($$('.wheel-list.r li'), { x: 40, autoAlpha: 0, duration: 0.7, stagger: 0.035, ease: 'power3.out', scrollTrigger: { trigger: w, start: 'top 75%' } });
}

/* ---------- ScrollVelocity marquee (React Bits port); only runs while on screen ---------- */
function marquee() {
  const wrap = document.querySelector<HTMLElement>('.marquee');
  if (!wrap) return;
  let visible = false;
  ScrollTrigger.create({ trigger: wrap, start: 'top bottom', end: 'bottom top', onToggle: (s) => (visible = s.isActive) });
  const rows = $$('.row', wrap).map((row) => ({ row, dir: Number(row.dataset.dir || 1), unit: row.firstElementChild as HTMLElement, x: 0 }));
  let boost = 0;
  gsap.ticker.add((_t, dt) => {
    if (!visible) return;
    const v = lenis ? lenis.velocity : 0;
    boost += (Math.max(-60, Math.min(60, v)) - boost) * 0.08;
    for (const r of rows) {
      const w = r.unit.offsetWidth; if (!w) continue;
      r.x = gsap.utils.wrap(-w, 0, r.x - r.dir * (0.045 * dt + boost * 0.35 * (dt / 16)));
      r.row.style.transform = `translate3d(${r.x}px,0,0)`;
    }
  });
}

/* ---------- generic scroll reveals (each plays once) ---------- */
function reveals() {
  $$('[data-split]').forEach((el) => {
    if (el.closest('.hero')) return;
    const parts = split(el, (el.dataset.split as 'words' | 'chars') || 'words');
    gsap.from(parts, { yPercent: 110, duration: 1.1, stagger: el.dataset.split === 'chars' ? 0.018 : 0.06, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
  });
  gsap.set('[data-reveal]', { autoAlpha: 0 });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 92%', once: true,
    onEnter: (els) => gsap.fromTo(els, { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.07, ease: 'power3.out', overwrite: true }),
  });
  $$('[data-img-reveal]').forEach((el) => {
    const img = el.querySelector('img');
    const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
    tl.fromTo(el, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: 1.3, ease: 'expo.inOut' });
    if (img) tl.fromTo(img, { scale: 1.3 }, { scale: 1, duration: 1.8, ease: 'expo.out' }, 0.1);
  });
  $$('[data-parallax]').forEach((el) => {
    const amt = Number(el.dataset.parallax || 0.15);
    gsap.fromTo(el, { yPercent: -amt * 50 }, { yPercent: amt * 50, ease: 'none', scrollTrigger: { trigger: el.closest('section') || el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
  $$('[data-count]').forEach(countUp);
  const ship = document.querySelector('.brands-sec .ship');
  if (ship) gsap.fromTo(ship, { x: 120, y: 80, rotation: 4 }, { x: -60, y: -40, rotation: 0, ease: 'none', scrollTrigger: { trigger: '.brands-sec', start: 'top bottom', end: 'bottom top', scrub: 1 } });
  const flags = $$('.flags li');
  if (flags.length) gsap.from(flags, { x: 60, autoAlpha: 0, duration: 0.8, stagger: 0.1, ease: 'expo.out', scrollTrigger: { trigger: '.flags', start: 'top 88%', once: true } });
  const banner = document.querySelector('.banner .bgimg');
  if (banner) gsap.to(banner, { yPercent: 12, ease: 'none', scrollTrigger: { trigger: '.banner', start: 'top top', end: 'bottom top', scrub: true } });
  const anchor = document.querySelector('.anchor-sec .bg');
  if (anchor) gsap.fromTo(anchor, { yPercent: -8 }, { yPercent: 8, ease: 'none', scrollTrigger: { trigger: '.anchor-sec', start: 'top bottom', end: 'bottom top', scrub: true } });
}

hero();
wheel();
if (reduce) {
  $$('[data-split]').forEach((el) => (el.style.visibility = 'visible'));
} else {
  reveals();
  marquee();
  // fonts and images change layout after first paint; re-measure so triggers fire at the right place
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh());
}
root.classList.add('m-ready');
