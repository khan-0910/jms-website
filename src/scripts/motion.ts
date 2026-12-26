// On every page: smooth scrolling, the header and phone menu, and a few effects tied to scrolling.
// Nothing runs on a timer, everything respects "reduced motion", and all content is visible without JavaScript.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $$ = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];

/* ---------- smooth scroll ---------- */
let lenis: Lenis | null = null;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.12, anchors: true, stopInertiaOnNavigate: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

/* ---------- header: clear over the opening photo, white after it, hidden while scrolling down ---------- */
const header = document.querySelector<HTMLElement>('.site-header')!;
const photo = document.querySelector<HTMLElement>('.hero, .banner, .post-hero');
let last = 0;
const onScroll = () => {
  const y = scrollY;
  header.classList.toggle('scrolled', y > (photo?.offsetHeight || 0) - 100);
  header.classList.toggle('up', y > 160 && y > last + 2 && !root.classList.contains('open'));
  if (Math.abs(y - last) > 2) last = y;
};
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- phone menu ---------- */
const burger = document.querySelector<HTMLButtonElement>('.burger')!;
const setMenu = (open: boolean) => {
  root.classList.toggle('open', open);
  burger.setAttribute('aria-expanded', String(open));
  $$('main, .site-footer').forEach((el) => { el.inert = open; });
  if (open) lenis?.stop(); else lenis?.start();
};
burger.addEventListener('click', () => setMenu(!root.classList.contains('open')));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('open')) { setMenu(false); burger.focus(); } });
addEventListener('pageshow', (e) => { if (e.persisted) setMenu(false); }); // Back brings the page back as it was left
matchMedia('(min-width: 961px)').addEventListener('change', () => setMenu(false));

/* ---------- numbers count up once, when they come into view ---------- */
function countUp(el: HTMLElement) {
  const m = el.textContent!.trim().match(/^([\d.]+)(.*)$/);
  if (!m) return;
  const o = { v: 0 };
  gsap.to(o, { v: parseFloat(m[1]), duration: 2.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true }, onUpdate: () => { el.textContent = Math.round(o.v) + m[2]; } });
}

if (!reduce) {
  $$('[data-count]').forEach(countUp);
  if (document.querySelector('.banner .bgimg')) gsap.to('.banner .bgimg', { yPercent: 9, ease: 'none', scrollTrigger: { trigger: '.banner', start: 'top top', end: 'bottom top', scrub: true } });
  // fonts and images change the layout after the first paint; measure again so effects start at the right place
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  addEventListener('load', () => ScrollTrigger.refresh());
}
