import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { WhitepaperPage } from '@/components/WhitepaperPage';

/** `/whitepaper`: the paper on the game and the $SOLRIFT token. */
export const metadata: Metadata = pageMetadata({
  title: 'Whitepaper: SolRift and the $SOLRIFT token | SolRift',
  description: 'The SolRift whitepaper: the voxel MMORPG in your browser, its world and classes, the two-currency economy, how the $SOLRIFT token is earned, spent and withdrawn on Solana, the fair-play rules, the technology and the roadmap.',
  path: '/whitepaper',
});

export default function WhitepaperRoute() {
  return (
    <div id="home-layer">
      <div id="home" className="front">
        <WhitepaperPage />
      </div>
    </div>
  );
}
