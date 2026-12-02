import type { Metadata } from 'next';

/**
 * What search engines and link previews are told about SolRift. One place, so every page says the same things the same way:
 * its own title and description, its canonical address, and a preview card (Open Graph for most sites and chat apps, Twitter's
 * for X). The website lives on the site host; the game on `play.` + that host is kept out of the index (see `app/game/page.tsx`).
 */
export const SITE_HOST = process.env.NEXT_PUBLIC_SITE_HOST || 'solrift.io';
export const SITE_URL = `https://${SITE_HOST}`;
export const SITE_NAME = 'SolRift';
export const SITE_TITLE = 'SolRift: a voxel adventure in your browser';
export const SITE_DESCRIPTION =
  'SolRift is a free voxel sandbox RPG that runs in your browser: mine, build, fight bosses, ride mounts and trade with other players in an endless world. Powered by Solana. No download.';

/** The picture a link preview shows (made by `scripts/make-icons.mjs`). */
export const SHARE_IMAGE = {
  url: '/og.jpg',
  width: 1200,
  height: 630,
  alt: 'SolRift: a warrior, a ranger, a mage and a knight look over a voxel kingdom at sunset, with a castle and a dragon in the sky.',
};

/** Words people search for; most engines ignore them, a few still read them. */
export const SITE_KEYWORDS = [
  'SolRift',
  'voxel game',
  'sandbox RPG',
  'browser game',
  'browser MMORPG',
  'voxel MMORPG',
  'Solana game',
  'play to earn',
  'multiplayer sandbox',
  'free online game',
];

interface PageSeo {
  /** The title of the page, the way it should show in a tab and in search results. */
  title: string;
  description: string;
  /** The page's own path on the site (`/market`): its canonical address. */
  path: string;
  /** Keep the page out of search results (a page that only exists to run the game). */
  noindex?: boolean;
  /** The preview card's picture, if the page has a better one than the default. */
  image?: { url: string; width?: number; height?: number; alt?: string };
}

/**
 * The metadata of a page: title, description, canonical address, preview cards and robots. The root layout cannot supply the cards
 * (a page's own `openGraph` replaces the layout's whole one, title included), so every page builds its own with this.
 */
export function pageMetadata({ title, description, path, noindex = false, image = SHARE_IMAGE }: PageSeo): Metadata {
  const images = [{ ...SHARE_IMAGE, ...image }];
  return {
    title,
    description,
    // (a page kept out of search has no address to point engines at)
    ...(noindex ? { robots: { index: false, follow: false } } : { alternates: { canonical: path } }),
    openGraph: { type: 'website', siteName: SITE_NAME, locale: 'en_US', url: path, title, description, images },
    twitter: { card: 'summary_large_image', title, description, images: images.map((i) => i.url) },
  };
}

/** Structured data as the text of a `<script type="application/ld+json">` tag. A `<` is escaped so no value can close the tag. */
export function jsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** What SolRift is, for search engines: a free browser game. */
export const VIDEO_GAME_LD = {
  '@context': 'https://schema.org',
  '@type': 'VideoGame',
  name: SITE_NAME,
  url: SITE_URL,
  description: SITE_DESCRIPTION,
  image: `${SITE_URL}${SHARE_IMAGE.url}`,
  genre: ['Sandbox', 'Role-playing', 'Adventure', 'MMORPG'],
  gamePlatform: 'Web browser',
  applicationCategory: 'Game',
  operatingSystem: 'Any',
  playMode: ['SinglePlayer', 'MultiPlayer'],
  inLanguage: 'en',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', availability: 'https://schema.org/InStock' },
};

/** The site itself, and who publishes it, on every page. */
export const SITE_LD = [
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    alternateName: 'Sol Rift',
    url: SITE_URL,
    inLanguage: 'en',
  },
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/icon-512.png`,
  },
];
