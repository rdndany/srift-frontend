import type { MetadataRoute } from 'next';
import { CLASS_IDS } from '@solrift/shared';
import { SITE_URL } from '@/lib/seo';

/**
 * `/sitemap.xml`: every page of the website. The game itself, the API and the development bench are not listed. There is no
 * `lastModified`: the pages have no date of their own, and a date that is always "now" teaches engines to ignore it.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number, changeFrequency: 'daily' | 'weekly' | 'monthly'): MetadataRoute.Sitemap[number] => ({
    // (the front page is the bare address, the same as its canonical one)
    url: `${SITE_URL}${path}`,
    changeFrequency,
    priority,
  });
  return [
    page('', 1, 'weekly'),
    page('/welcome', 0.8, 'monthly'),
    page('/beyond', 0.8, 'monthly'),
    ...CLASS_IDS.map((id) => page(`/classes/${id}`, 0.7, 'monthly')),
    page('/market', 0.7, 'daily'),
    page('/token', 0.7, 'monthly'),
    page('/whitepaper', 0.7, 'monthly'),
    page('/shop', 0.6, 'monthly'),
    page('/leaderboards', 0.6, 'daily'),
    page('/farm', 0.5, 'monthly'),
  ];
}
