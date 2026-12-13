import { getCollection } from 'astro:content';

export const getInsights = async () =>
  (await getCollection('insights', (p) => !p.data.draft)).sort((a, b) => b.data.date.getTime() - a.data.date.getTime());

export const fmtDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const readMins = (body = '') => Math.max(1, Math.round(body.split(/\s+/).length / 220));
