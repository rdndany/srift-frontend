import type { Metadata } from 'next';
import GameView from '@/components/GameView';
import { pageMetadata } from '@/lib/seo';

/** (the game is not a page to find in search: the website is, and links to it) */
export const metadata: Metadata = pageMetadata({ title: 'Play SolRift: choose your hero', description: 'Play SolRift, a free voxel adventure, in your browser.', path: '/', noindex: true });

/** `/game`: where PLAY on the front page leads (see `game/route.ts`): the steps before the game, then the game itself. */
export default function Game() {
  return <GameView />;
}
