import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
export default defineConfig({
  site: 'https://jmsgroup.jp',
  trailingSlash: 'always',
  // sitemap-index.xml for Search Console and Bing (replaces Yoast's sitemap_index.xml)
  integrations: [sitemap({ filter: (page) => !/\/404\/?$/.test(page) })],
  // load the next page while the pointer hovers a link, so navigation feels instant
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  redirects: {
    '/shop/': '/products/',
    '/product/shaft-generator/': '/product/auxiliary-engine-shaft-generator/',
    '/sample-page/': '/',
    '/demohome/': '/',
    '/home-script/': '/',
    '/popup/get-a-quote/': '/enquire/',
    '/popup/contact-us-pop/': '/enquire/',
  },
});
