// On every page: smooth scrolling and the phone menu.
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

const root = document.documentElement;
const $$ = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
const lenis = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : new Lenis({ autoRaf: true, lerp: 0.12, anchors: true, stopInertiaOnNavigate: true });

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
