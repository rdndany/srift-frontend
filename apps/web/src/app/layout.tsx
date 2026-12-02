import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SiteToaster } from '@/components/SiteToaster';
import { SHARE_IMAGE, SITE_DESCRIPTION, SITE_KEYWORDS, SITE_LD, SITE_NAME, SITE_TITLE, SITE_URL, jsonLd } from '@/lib/seo';
import './globals.css';

export const metadata: Metadata = {
  // (what a relative address in any page's metadata is made absolute against)
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: '%s' },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: SITE_KEYWORDS,
  category: 'games',
  openGraph: { type: 'website', siteName: SITE_NAME, locale: 'en_US', url: '/', title: SITE_TITLE, description: SITE_DESCRIPTION, images: [SHARE_IMAGE] },
  twitter: { card: 'summary_large_image', title: SITE_TITLE, description: SITE_DESCRIPTION, images: [SHARE_IMAGE.url] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } },
  // (the tab icon, /favicon.ico and the Apple touch icon are the files `icon.svg`, `favicon.ico` and `apple-icon.png` beside this one; the web app manifest is `manifest.ts`)
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#150a26',
  // (draw under the notch and the home bar; the pages clear them with the safe-area insets, see components/responsive.css)
  viewportFit: 'cover',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/fonts/Monocraft.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
        {SITE_LD.map((d, i) => (
          <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(d) }} />
        ))}
      </head>
      <body>
        {children}
        <SiteToaster />
      </body>
    </html>
  );
}
