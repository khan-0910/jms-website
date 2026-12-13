# JMS Group website (rebuild, preview)

Static Astro site rebuilt from the Nov 2026 WordPress export. **Not live and not deployed.** Nothing goes to Vercel or changes DNS until JMS approves.

## Run it

```
npm install
npm run dev      # http://localhost:4321
npm run build    # static output in dist/
```

This PC's Windows application control blocks native build binaries, so `package.json` overrides Rollup and esbuild with their WebAssembly versions. On Vercel the overrides can stay; they are only slower.

## What's here

- 7 pages (Home, About Us, Products, Clients, Collaboration, Our Bankers, Our Locations), plus Enquire and 404
- 44 product pages at the same URLs as today (`/product/<slug>/`), so no redirects are needed for them
- Product catalogue with brand-origin filter and search; old `?country=182` links still work
- Redirects for retired URLs (`/shop/`, `/sample-page/`, `/demohome/`, `/home-script/`, popups, `/product/shaft-generator/`)
- Content and offices in `src/data/site.ts`, products in `src/data/products.json`, client logos in `src/data/clients.txt`
- Look and layout copied from the live site: same fonts (Bebas Neue + Poppins), colours (navy `#143d75`, red `#ed2124`) and theme graphics (`public/theme/`, taken from the live Avada child theme)

## Motion

All in `src/scripts/motion.ts`, using GSAP + ScrollTrigger and Lenis (no React on the page).

- Lenis smooth scroll, driven by GSAP's ticker so ScrollTrigger stays in sync
- Home hero: scroll-driven like the live site. On desktop it pins, and each scroll brings in the next panel (white, red, navy), settling on a slide (Lenis Snap). Nothing changes on a timer. On phones the panels stack as normal sections.
- Hover prefetch (Astro `prefetch`) so the next page is already loaded when you click
- Product propeller: turns with scroll; hovering a product name shows its photo in the hub
- "Navigating beyond storms" marquee that speeds up and reverses with scroll velocity
- Word-by-word heading reveals, count-up stats, image reveals and parallax on every page
- Full-screen menu (Escape closes it, focus returns to the button)
- The React Bits effects used (SplitText, CountUp, ScrollVelocity) are rewritten in plain GSAP so the site ships no React
- `prefers-reduced-motion` turns all of it off; content is visible if JavaScript fails

## Enquiry form

`api/enquiry.js` is a Vercel serverless function. It emails each enquiry to `sales@jmsgroup.jp` with the attachment (max 4 MB; PDF, Word, Excel or images). Nothing is stored. A hidden honeypot field and a 3-second minimum fill time filter spam.

Environment variables to set in Vercel:

| Variable | Value |
|---|---|
| `SMTP_HOST` | `smtp.office365.com` |
| `SMTP_PORT` | `587` |
| `SMTP_USER` / `SMTP_PASS` | a Microsoft 365 mailbox that is allowed to send with SMTP AUTH (JMS IT to provide) |
| `MAIL_FROM` | that mailbox's address |
| `MAIL_TO` | optional, defaults to `sales@jmsgroup.jp` |

Test without sending anything: `MAIL_DRY_RUN=1 node scripts/test-enquiry.mjs`.

## Before launch (needs decisions)

1. **Enquiry form mailbox**: JMS IT must provide a Microsoft 365 mailbox with SMTP AUTH enabled (see the table above). Until then the form returns an error that points people to `sales@jmsgroup.jp`.
2. **Consent + analytics**: add the approved CMP, then GTM/GA4 per the audit plan. No tracking is included now.
3. **Domain and DNS**: transfer from the designers. Keep the Microsoft 365 MX, SPF and DMARC records exactly as they are.
4. **Content review**: dropped the lorem-ipsum "Achievement" section and placeholder testimonials from the old About page. Check the stats (25+, 100K, 600+, 7K), the office list, and the duplicate "WINCHES" product (`/product/winches-2/`).
5. **SEO**: write real titles and descriptions; 31 products are uncategorized.

## Preview on GitHub Pages

Every push to `main` builds the site and publishes it to GitHub Pages (`.github/workflows/pages.yml`).
Pages serves the site from `/<repo-name>/`, so `scripts/pages-base.mjs` prefixes all root paths after the build.
The preview is marked `noindex` so it never competes with jmsgroup.jp in search.
The enquiry form doesn't send from the preview, because Pages can't run `api/enquiry.js`. It works once deployed on Vercel.
