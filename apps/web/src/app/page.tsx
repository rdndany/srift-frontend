import type { Metadata } from 'next';
import GameView from '@/components/GameView';
import { SeoIntro } from '@/components/SeoIntro';
import { SITE_DESCRIPTION, SITE_TITLE, pageMetadata } from '@/lib/seo';

/** `/`: the front page of the website (on the game's host the same address is rewritten to `/game`, see `next.config.ts`). */
export const metadata: Metadata = pageMetadata({ title: SITE_TITLE, description: SITE_DESCRIPTION, path: '/' });

export default function Home() {
  return (
    <>
      <GameView />
      <SeoIntro />
    </>
  );
}
