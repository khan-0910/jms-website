import rss from '@astrojs/rss';
import { getInsights } from '../../data/insights';

export async function GET(context) {
  const posts = await getInsights();
  return rss({
    title: 'JMS Group — Maritime Insights',
    description: 'A weekly brief on the shipping news that matters to ship owners, superintendents and engine rooms.',
    site: context.site,
    items: posts.map((p) => ({ title: p.data.title, description: p.data.description, pubDate: p.data.date, link: `/insights/${p.id}/` })),
  });
}
