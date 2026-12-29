// Home page: office clocks, the four equipment panels, the ship clip, and the scroll through the word "Innovation".
// With reduced motion switched on, everything is shown standing still (see .fly in home.css and index.astro).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll<T>(s)];

/* local time in each office; the browser knows each zone's summer time */
const clocks = $$('.place time').map((el) => ({ el, f: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: el.dataset.z }) }));
const tick = () => clocks.forEach((c) => { c.el.textContent = c.f.format(); });
tick(); setInterval(tick, 10000);

/* equipment panels: open on hover with a mouse, on tap or Enter otherwise */
const areas = $$('.area');
const openArea = (a: HTMLElement) => areas.forEach((x) => { x.classList.toggle('on', x === a); x.querySelector('button')!.setAttribute('aria-expanded', String(x === a)); });
const hover = matchMedia('(hover: hover) and (min-width: 961px)');
areas.forEach((a) => {
  a.querySelector('button')!.addEventListener('click', () => openArea(a));
  a.addEventListener('pointerenter', () => { if (hover.matches) openArea(a); });
});

/* The belt of client logos: a second copy follows the first, so it never ends. It runs only while it is near the screen. */
const belt = $('.belt');
if (!reduce) {
  const copy = belt.firstElementChild!.cloneNode(true) as HTMLElement;
  copy.setAttribute('aria-hidden', 'true');
  belt.append(copy);
  belt.classList.add('moves');
  new IntersectionObserver(([e]) => {
    belt.classList.toggle('run', e.isIntersecting);
    if (e.isIntersecting) belt.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; }); // logos off to the side would otherwise slide in blank
  }, { rootMargin: '600px' }).observe(belt);
}

/* The ship clip. A still shows first; the clip fades in only once it is really playing, so it is never blank.
   Vimeo's own choice stays at 720p on laptops, so ask for 1080p, the largest there is; phones keep the lighter automatic choice. */
const sea = $('.sea'), hold = $<HTMLButtonElement>('.hold');
if (!reduce) new IntersectionObserver((e, o) => {
  if (!e[0].isIntersecting) return;
  o.disconnect();
  const f = document.createElement('iframe');
  const say = (method: string, value?: string) => f.contentWindow?.postMessage(JSON.stringify({ method, value }), 'https://player.vimeo.com');
  Object.assign(f, { title: 'Container ship at sea', allow: 'autoplay', tabIndex: -1, src: 'https://player.vimeo.com/video/864263659?h=f319789c4e&background=1&autoplay=1&loop=1&muted=1&dnt=1' + (matchMedia('(min-width: 961px)').matches ? '&quality=1080p' : '') });
  addEventListener('message', (ev) => {
    if (ev.origin !== 'https://player.vimeo.com' || ev.source !== f.contentWindow) return;
    let d = ev.data; try { d = typeof d === 'string' ? JSON.parse(d) : d; } catch { return; }
    if (d.event === 'ready') say('addEventListener', 'playProgress');
    if (d.event === 'playProgress' && d.data?.seconds > 0.15 && !f.classList.contains('on')) { f.classList.add('on'); hold.hidden = false; }
  });
  sea.append(f);
  let on = true;
  hold.addEventListener('click', () => { on = !on; say(on ? 'play' : 'pause'); hold.textContent = on ? 'Pause video' : 'Play video'; });
}, { rootMargin: '900px' }).observe(sea);

if (!reduce) document.fonts.ready.then(() => {
  gsap.matchMedia().add('(min-width: 961px)', () => {
    // where the middle of the "I" in "Innovat(i)on" sits, as a share of the word's width
    const word = $('.cover b'), r = document.createRange();
    r.setStart(word.firstChild!, 7); r.setEnd(word.firstChild!, 8);
    const i = r.getBoundingClientRect(), w = word.getBoundingClientRect(), at = (i.left + i.width / 2 - w.left) / w.width;
    gsap.set(word, { transformOrigin: `${at * 100}% 50%`, force3D: false });
    gsap.set('.after .left > *, .after dl div', { opacity: 0 });
    gsap.timeline({ scrollTrigger: { trigger: '.voyage', start: 'top top', end: 'bottom bottom', scrub: 0.5, invalidateOnRefresh: true } })
      .to('.lead-in', { opacity: 0, duration: 0.1 }, 0.03)
      .to(word, { scale: 110, duration: 0.5, ease: 'expo.in', force3D: false }, 0.02)
      .to(word, { x: () => (0.5 - at) * word.offsetWidth, duration: 0.34, ease: 'sine.inOut' }, 0.04)
      .to('.cover', { autoAlpha: 0, duration: 0.02 }, 0.51)
      .to('.voyage .stage', { '--shade': 1, duration: 0.12 }, 0.5)
      .fromTo('.after .big', { opacity: 0 }, { opacity: 1, duration: 0.12 }, 0.54)
      .fromTo('.after .left > :not(.big)', { opacity: 0 }, { opacity: 1, duration: 0.12 }, 0.58)
      .fromTo('.after dl div', { opacity: 0 }, { opacity: 1, duration: 0.12 }, 0.58)
      .to({}, { duration: 0.16 });
  });
});
