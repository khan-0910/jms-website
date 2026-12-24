import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import optimizeImages from './scripts/optimize-images.mjs';
export default defineConfig({
  site: 'https://jmsgroup.jp',
  trailingSlash: 'always',
  // sitemap-index.xml for Search Console and Bing (replaces Yoast's sitemap_index.xml)
  // articles have their own sitemap, written by the server
  integrations: [sitemap({ filter: (page) => !/\/(404|admin|tpl\/.*)\/?$/.test(page), customSitemaps: ['https://jmsgroup.jp/sitemap-insights.xml'] }), optimizeImages()],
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
