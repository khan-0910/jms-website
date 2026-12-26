# JMS Group website (rebuild, preview)

Static Astro site rebuilt from the Nov 2026 WordPress export. **Not live yet.** It is hosted on Railway; DNS for jmsgroup.jp stays as it is until JMS approves.

## Run it

```
npm install
npm run dev      # http://localhost:4321
npm run build    # static output in dist/
npm start        # production server on http://localhost:3000 (needs a build)
npm test         # checks pages, redirects, headers, the form, /admin and articles; sends no email
```

This PC's Windows application control blocks native build binaries, so `package.json` overrides Rollup and esbuild with their WebAssembly versions. On Railway the overrides can stay; they are only slower.

## What's here

- 7 pages (Home, About Us, Products, Clients, Collaboration, Our Bankers, Our Locations), plus Enquire and 404
- 44 product pages at the same URLs as today (`/product/<slug>/`), so no redirects are needed for them
- Product catalogue with brand-origin filter and search; old `?country=182` links still work
- Redirects for retired URLs (`/shop/`, `/sample-page/`, `/demohome/`, `/home-script/`, popups, `/product/shaft-generator/`)
- Content and offices in `src/data/site.ts`, products in `src/data/products.json`, client logos in `src/data/clients.txt`
- Look: "design A". Same fonts (Bebas Neue + Poppins) and colours (navy `#143d75`, red `#ed2124`) as the old site, new layout. Shared styles in `src/styles/global.css`, the home page's own in `home.css`
- Large photos in `public/images/photos/` (two sizes each, placed with `src/components/Photo.astro`). They are free-licence Unsplash photos, not JMS ships or staff; replace a file with the same name to swap one
- `public/theme/` holds the flags and the old theme's graphics (most are no longer shown)

## Motion

`src/scripts/motion.ts` runs on every page, `src/scripts/home.ts` on the home page only. GSAP + ScrollTrigger and Lenis, no React.

- Lenis smooth scroll, driven by GSAP's ticker so ScrollTrigger stays in sync
- Header: clear over the opening photo, white after it, hidden while scrolling down. Phone menu below 961 px (Escape closes it)
- Home: scrolling moves through the "I" of "Innovation" onto the ship clip (a still picture shows until the Vimeo clip plays), equipment panels open on hover or tap, office clocks show local time
- Hover prefetch (Astro `prefetch`) so the next page is already loaded when you click
- `prefers-reduced-motion` turns the movement off; content is visible if JavaScript fails

## Enquiry form

`api/enquiry.js` runs inside `server/index.mjs`. It emails each enquiry to `sales@jmsgroup.jp` with the attachment (max 4 MB; PDF, Word, Excel or images). Nothing is stored. A hidden honeypot field and a 3-second minimum fill time filter spam, and each visitor can send 5 enquiries per 10 minutes.

**Railway allows SMTP only on the Pro plan and above.** On Hobby, sending fails and the form tells people to email `sales@jmsgroup.jp`; it would need an email service with an HTTPS API instead.

Environment variables to set in Railway (service > Variables):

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
The enquiry form, `/admin` and articles don't work on the preview, because Pages can't run the server. It works on Railway once the mailbox variables are set.

## Analytics and consent

This follows the audit plan (Milestones 3–5): reuse the existing GA4 property, put it behind consent, and add GTM later.

- **Nothing from Google loads until a visitor chooses "Accept all" (cookie card: `src/components/CookieChoice.astro`).** "Accept necessary" runs only our own article visit counts, "Reject all" counts nothing. Consent Mode v2 defaults to "denied" in `<head>`, and a "Cookie settings" link in the footer lets visitors change their mind. Leaving "Accept all" also clears `_ga` cookies.
- **Tags are set by environment variables, so previews never send data to the real property.**

| Variable | Where | Value |
| --- | --- | --- |
| `PUBLIC_GA4_ID` | Railway (at launch) | `G-GNJWX60WF8`, the existing property. Set it once the owner is found and the privacy adviser approves |
| `PUBLIC_GTM_ID` | Railway (at launch) | `GTM-…` once the JMS container exists. When set, GTM replaces direct gtag, so nothing is counted twice |
| `PUBLIC_BING_VERIFICATION` | Railway | Bing token, or import the site from Search Console instead |
| `PUBLIC_CONSENT_PREVIEW=1` | GitHub Pages, and Railway before launch | Shows the banner but loads no tags |

- **Events, from the audit spec (`src/scripts/analytics.ts`):**
  - `page_view` with `content_group`
  - `contact_click` (`cta_text`, `cta_location`)
  - `email_click` (`mailbox`, the part before the @ only)
  - `phone_click`, `whatsapp_click`
  - `enquiry_start`, `enquiry_submit` (mark it as the key event in GA4) and `enquiry_error` (`error_type`)
  - File downloads are covered by GA4 enhanced measurement.
- **No form field values, names, emails or phone numbers are ever sent.**
- **Search Console:** the existing verification token is in the page head. The sitemap is now `/sitemap-index.xml` (Yoast's was `/sitemap_index.xml`), so resubmit it after launch.
- **Still needs a person:**
  - the cookie and privacy policy text (legal review)
  - GA4 settings (14-month retention, internal traffic filter, Signals off)
  - the Looker Studio report

## Maritime insights (articles) and /admin

JMS writes its own articles at **`/admin`** on the site. There is no automatic post and there are no news feeds.

- One login, from the Railway variables `ADMIN_USER` and `ADMIN_PASSWORD` (12 characters or more). Changing the password signs everyone out. Five wrong tries lock that visitor out for 15 minutes.
- **Articles:** write or paste from Word, add photos, preview, save as a draft, publish, take off the site, delete. A later date publishes the article on that day (Japan time). The web address is fixed after the first publish.
- **On the site:** the newest three are on the home page. All of them stay at `/insights/`, in `/insights/rss.xml` and in `/sitemap-insights.xml`.
- **Links in articles** can only go to this site, an email address or a phone number. Links to other websites are removed when pasted (`server/safe-link.mjs`).
- **Visitors:** visits, average time on the article and countries, per article and period. A visit is recorded only after the visitor chooses "Accept all" or "Accept necessary". Each record is a random id, article, day, country and seconds. The IP address is used in memory to find the country and is never stored. Visits by a signed-in admin and by robots are left out.

| File | What it does |
| --- | --- |
| `server/store.mjs` | The database: one SQLite file with articles, photos, visits and sessions |
| `server/insights.mjs` | Fills the page templates built by Astro (`src/pages/tpl/`, `src/pages/insights/index.astro`, the home page strip) |
| `server/admin.mjs`, `src/pages/admin.astro`, `src/scripts/admin.ts` | Login, editor and figures |
| `server/visits.mjs`, `src/scripts/visits.ts` | Visit counting |

**Storage.** On Railway the file is on the service's volume (`RAILWAY_VOLUME_MOUNT_PATH`). Without a volume `/admin` refuses to save. "Download backup" in `/admin` gives a full copy of the file; GitHub does not hold the articles.

**On this computer.** `/admin` and articles need the production server: put `ADMIN_USER` and `ADMIN_PASSWORD` in `.env` (git-ignored), then `npm run build` and `npm start`. Local articles are kept in `data/` and are separate from the live ones.

Country data: `@ip-location-db/geo-whois-asn-country-mmdb` (CC0). Update the package now and then to keep it current.

## Privacy page

`src/content/policy/privacy.md` is a draft and is git-ignored, because this repo is public. `npm run dev` shows it at `/privacy-policy/`; builds leave it out.
To publish after JMS's adviser approves it: fill in every item in [square brackets], remove the draft note, set `approved: true`, delete the
`src/content/policy/` line from `.gitignore`, and commit. The footer and cookie banner links then appear by themselves.

## Images and fonts

`scripts/optimize-images.mjs` runs at the end of every build. It writes WebP copies and phone sizes into `dist/`; the originals in `public/` are never changed.
Bebas Neue and Poppins are served from this site, so no visitor IP address goes to Google Fonts.

## Railway

Test address: https://jms-website-production.up.railway.app (project `jms-website`, Singapore region).
Railway runs `npm run build`, then `npm start`. These are set by hand in the service's Settings, because new Railway services ignore `railway.json`: health check path `/healthz`, region, domain (port 8080).
A volume mounted at `/data` holds the articles. Variables: `ADMIN_USER`, `ADMIN_PASSWORD`, the mailbox ones above and the `PUBLIC_*` ones.
Automatic redeploys on a push to `main` need Railway's GitHub app to have access to this repo. Without it, deploy by hand from Railway. Articles don't need a deploy.
`server/index.mjs` serves `dist/` and adds security headers and cache times. `server/redirects.mjs` holds the redirects from old WordPress addresses.
Any address other than jmsgroup.jp is served with `noindex`, so the `*.up.railway.app` copy stays out of search results.
`PUBLIC_*` variables are read at build time, so redeploy after changing one.

## Uptime

`.github/workflows/uptime.yml` checks https://jmsgroup.jp every 30 minutes (three pages and the HTTPS certificate). GitHub emails on a failed run.
Set the repo variable `UPTIME_URL` to watch another address.

## Extra analytics events

`service_view` (product pages and ship repair, once per page) and `brochure_download` (links to PDF, Office or ZIP files). Both wait for consent.
GA4's enhanced measurement also records `file_download`, so report on one of the two, not both.
