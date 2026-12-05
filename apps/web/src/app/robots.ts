import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

/**
 * `/robots.txt`. The whole website may be read. The server's API and the development bench are not for search engines. The game pages
 * (`/game`, `/play`) are left open to be fetched on purpose: they say `noindex` themselves, and a page that is not fetched cannot say it.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/wing-lab', '/admin'] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
