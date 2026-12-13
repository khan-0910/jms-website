import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://jmsgroup.jp',
  trailingSlash: 'always',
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
