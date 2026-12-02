import type { Metadata } from 'next';
import GameView from '@/components/GameView';
import { pageMetadata } from '@/lib/seo';

/** (the game is not a page to find in search: the website is, and links to it) */
export const metadata: Metadata = pageMetadata({ title: 'Play SolRift', description: 'Play SolRift, a free voxel adventure, in your browser.', path: '/', noindex: true });

/** `/play` and `/play/<name>`: straight into the online realm (see `game/route.ts`). */
export default function Play() {
  return <GameView />;
}
