// Old WordPress addresses -> new pages. Checked by scripts/test-server.mjs.
const exact = {
  '/sitemap_index.xml': '/sitemap-index.xml',
  '/sitemap.xml': '/sitemap-index.xml',
  '/feed': '/insights/rss.xml',
  '/shop': '/products/equipment/',
  '/product/shaft-generator': '/product/auxiliary-engine-shaft-generator/',
  '/sample-page': '/',
  '/demohome': '/',
  '/home-script': '/',
};
const prefixes = [
  ['/product-category/', '/products/equipment/'],
  ['/popup/', '/enquire/'],
  ['/slick-slides/', '/about-us/'],
  ['/slide-group/', '/about-us/'],
];

export function redirectFor(path) {
  const bare = path.length > 1 ? path.replace(/\/$/, '') : path;
  if (Object.hasOwn(exact, bare)) return exact[bare];
  for (const [from, to] of prefixes) if ((bare + '/').startsWith(from)) return to;
  // images only: other old uploads (customers' attachments) must never be reachable here
  const img = path.match(/^\/wp-content\/uploads\/([\w\-./%]+\.(?:jpe?g|png|webp|svg))$/i);
  return img ? '/images/' + img[1] : null;
}
