import { CLASSES, CLASS_IDS } from '@solrift/shared';
import { SITE_DESCRIPTION, SITE_TITLE, VIDEO_GAME_LD, jsonLd } from '@/lib/seo';

/**
 * What the front page says to a reader that does not run its script (a search engine's first look, a link checker, a screen reader):
 * what SolRift is and where each page of the site is, as real text and real links. The title screen on top of it is drawn by the
 * browser, so without this the page's own HTML is an empty box. It is out of sight, not out of the page (see `.seo-only`).
 */
export function SeoIntro() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(VIDEO_GAME_LD) }} />
      <section className="seo-only" aria-label="About SolRift">
        <h2>{SITE_TITLE}</h2>
        <p>{SITE_DESCRIPTION}</p>
        <nav aria-label="SolRift pages">
          <ul>
            <li>
              <a href="/welcome">What SolRift is</a>
            </li>
            <li>
              <a href="/beyond">The World Beyond: an endless planet made from a seed</a>
            </li>
            {CLASS_IDS.map((id) => (
              <li key={id}>
                <a href={`/classes/${id}`}>
                  {CLASSES[id].name}: {CLASSES[id].tagline}
                </a>
              </li>
            ))}
            <li>
              <a href="/market">The Market: the Auction House of the realm</a>
            </li>
            <li>
              <a href="/token">$SOLRIFT: the token of the realm</a>
            </li>
            <li>
              <a href="/whitepaper">Whitepaper: the game and the $SOLRIFT token explained</a>
            </li>
            <li>
              <a href="/shop">The Shop: spend your $SOLRIFT</a>
            </li>
            <li>
              <a href="/leaderboards">Leaderboards</a>
            </li>
            <li>
              <a href="/farm">Daily check-in and the offline farm</a>
            </li>
          </ul>
        </nav>
      </section>
    </>
  );
}
