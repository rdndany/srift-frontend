import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { BoardsPage } from '@/components/BoardsPage';

/** `/leaderboards`: Survival Island days, and realm character level. */
export const metadata: Metadata = pageMetadata({
  title: 'Leaderboards | SolRift',
  description: 'Survival Island ranked by days survived, and the realm ranked by character level.',
  path: '/leaderboards',
});

export default function LeaderboardsRoute() {
  return (
    <div id="home-layer">
      <div id="home" className="front">
        <BoardsPage />
      </div>
    </div>
  );
}
