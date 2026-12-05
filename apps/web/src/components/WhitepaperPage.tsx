'use client';

import { ACH_TIERS, ACH_TIER_ORDER, CLASSES, CLASS_IDS, CLASS_LEVELS, GAME_VERSION, OUTFITS, OUTPOSTS, VAULTS, achievementsFor } from '@solrift/shared';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SiteNav } from './SiteNav';
import { ClickSparks, CountUp, Embers, Reveal, useFrontMotion } from './fx';
import { useTokenBalance } from './TokenWallet';
import { useToken, type TokenLiveInfo } from '../token/store';
import { lobbyUrl } from '../game/route';
import { SCROLL_KEY, goBeyond, goFarm, goMarket, goRanks, goShop, goToken } from './frontNav';
import { ART } from './homeAssets';
import { FAIR_PLAY, STAGE_LABEL, TOKEN, earningsFor, roadmapFor, utilitiesFor } from './tokenInfo';
import './home.css';
import './front.css';
import './classPage.css';
import './tokenPage.css';
import './whitepaper.css';
import './responsive.css';

/** The multiplayer deeds the token pays. */
const REALM_DEEDS = achievementsFor('realm');

/** The edition of this paper: raise it when the paper changes in substance. */
const EDITION = { number: '1.0', date: 'December 2026' } as const;

const SOON = 'Set at launch';

/** The chapters, in order: the contents list and the headings are made from this one list. */
const CHAPTERS = [
  { id: 'wp-abstract', title: 'Abstract' },
  { id: 'wp-vision', title: 'Vision and principles' },
  { id: 'wp-game', title: 'The game' },
  { id: 'wp-world', title: 'The world' },
  { id: 'wp-progress', title: 'Progression' },
  { id: 'wp-economy', title: 'Two currencies' },
  { id: 'wp-token', title: 'The $SOLRIFT token' },
  { id: 'wp-flow', title: 'How the tokens flow' },
  { id: 'wp-params', title: 'The parameters' },
  { id: 'wp-fair', title: 'Fair play' },
  { id: 'wp-tech', title: 'Technology and security' },
  { id: 'wp-road', title: 'Roadmap' },
  { id: 'wp-risk', title: 'Risks and disclaimer' },
] as const;

/** Goes to the front page (or a part of it). */
const toFront = (id: string | null) => {
  try {
    if (id) sessionStorage.setItem(SCROLL_KEY, id);
  } catch {
    /* no storage: the page just opens at the top */
  }
  location.assign('/');
};

/** A chapter: its number, its title and its body. */
function Chapter({ n, id, kicker, title, children }: { n: number; id: string; kicker: string; title: ReactNode; children: ReactNode }) {
  return (
    <section className="wp-ch" id={id} data-chapter>
      <Reveal className="wp-ch-head">
        <span className="wp-ch-n" aria-hidden="true">
          {String(n).padStart(2, '0')}
        </span>
        <div>
          <small>{kicker}</small>
          <h2>{title}</h2>
        </div>
      </Reveal>
      <div className="wp-body">{children}</div>
    </section>
  );
}

/** One figure of the strip under the title. */
function Figure({ to, suffix = '', label, note }: { to: number; suffix?: string; label: string; note: string }) {
  return (
    <li>
      <b>
        <CountUp to={to} />
        {suffix}
      </b>
      <span>{label}</span>
      <small>{note}</small>
    </li>
  );
}

/** A callout set in the margin of the text. */
function Note({ title, children, tone = 'gold' }: { title: string; children: ReactNode; tone?: 'gold' | 'violet' | 'green' }) {
  return (
    <aside className={`wp-note ${tone}`}>
      <b>{title}</b>
      <p>{children}</p>
    </aside>
  );
}

/** `/whitepaper`: the paper on the game and its token, set out as a document. */
export function WhitepaperPage() {
  const root = useRef<HTMLDivElement>(null);
  useFrontMotion(root);
  const info: TokenLiveInfo | null = useToken((s) => s.info);
  const loadInfo = useToken((s) => s.loadInfo);
  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);
  useTokenBalance();
  const live = info?.live ?? false;
  const progress = { live, withdrawals: info?.withdrawals ?? false, clearRewards: info?.limits.clearRewards ?? [], slotPrices: info?.limits.slotPrices ?? [], stashPrices: info?.limits.stashPrices ?? [], bountyRewards: info?.limits.bountyRewards ?? [], keyPrice: info?.limits.keyPrice ?? 0, outfitPrices: info?.limits.outfitPrices ?? [] };
  const utilities = utilitiesFor(progress);
  const earnings = earningsFor(progress);
  const roadmap = roadmapFor(progress);

  // The chapter on screen, for the list of contents.
  const [here, setHere] = useState<string>(CHAPTERS[0].id);
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const layer = document.getElementById('home-layer');
    const chapters = Array.from(document.querySelectorAll<HTMLElement>('[data-chapter]'));
    const onScroll = () => {
      const line = window.innerHeight * 0.32;
      let cur = chapters[0]?.id ?? '';
      for (const c of chapters) if (c.getBoundingClientRect().top <= line) cur = c.id;
      setHere(cur);
      const doc = document.getElementById('wp-doc');
      if (doc) {
        const r = doc.getBoundingClientRect();
        const total = r.height - window.innerHeight * 0.6;
        setPct(Math.max(0, Math.min(1, total > 0 ? (window.innerHeight * 0.3 - r.top) / total : 0)));
      }
    };
    onScroll();
    (layer ?? window).addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      (layer ?? window).removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // The page opens at the top, whatever the last page was scrolled to.
  useEffect(() => {
    document.getElementById('home-layer')?.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const scrollTo = (to: string) => document.getElementById(to)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const play = () => {
    void import('./GameLobby').then(({ saveLobbyChoice }) => {
      saveLobbyChoice({ way: 'multi', mode: 'survival' });
      location.assign(lobbyUrl({ way: 'multi', mode: 'survival' }));
    });
  };

  const limits = info?.limits;
  const num = (n: number | undefined, unit = '$SOLRIFT'): ReactNode => (live && n !== undefined ? `${n.toLocaleString()} ${unit}` : <span className="tk-soon">{SOON}</span>);
  const list = (n: readonly number[] | undefined): ReactNode => (live && n && n.length ? n.join(' · ') + ' $SOLRIFT' : <span className="tk-soon">{SOON}</span>);
  const facts: [string, ReactNode][] = [
    ['Name', `${TOKEN.name} ($${TOKEN.ticker})`],
    ['Network', TOKEN.network],
    ['Standard', TOKEN.standard],
    ['Total supply', info?.supply ?? <span className="tk-soon">Announced at launch</span>],
    ['Decimals', info?.decimals ?? <span className="tk-soon">Announced at launch</span>],
    ['Official address', info?.mint ? <code className="wp-mint">{info.mint}</code> : <span className="tk-soon">Announced at launch</span>],
  ];
  const params: [string, ReactNode, string][] = [
    ['Daily reward pool', num(limits?.dailyPool), 'The most the whole game may pay out per UTC day, across everyone. When it is dry, rewards stop until tomorrow.'],
    ['Per-wallet daily reward cap', num(limits?.walletDailyReward), 'The most one wallet can be rewarded per UTC day, however many heroes it plays.'],
    ['Minimum withdrawal', num(limits?.minWithdraw), 'The smallest amount that can be sent to a wallet at once.'],
    ['Per-wallet daily withdrawal', num(limits?.walletDailyWithdraw), 'The most one wallet can withdraw per UTC day.'],
    ['Dungeon clear rewards', list(limits?.clearRewards), 'What the first, second and following clears of the Hollow Deep pay through one UTC day; after the list, nothing until tomorrow.'],
    ['Daily bounties', list(limits?.bountyRewards), 'The easy, the medium and the hard bounty of the day, each paid once per wallet per day.'],
    ['Auction House cut', live ? '5%' : <span className="tk-soon">{SOON}</span>, 'Kept by the treasury on every sale priced in $SOLRIFT, never paid out again except through the reward pool.'],
  ];

  return (
    <div className="fp cp tk wp" ref={root} style={{ '--c': '#ffb02e' } as CSSProperties}>
      <ClickSparks />

      <div className="fp-rail" data-no-play>
        <button className="fp-brand" onClick={() => toFront(null)} aria-label="SolRift, to the front page">
          <img src="/art/solrift-token-logo.png" alt="SolRift" draggable={false} />
        </button>
        <SiteNav
          links={[
            { label: 'Play', className: 'fp-link-play', onClick: play },
            { label: 'The World', onClick: goBeyond },
            { label: 'Classes', onClick: () => toFront('site-features') },
            { label: 'Expansions', onClick: () => toFront('l-expansions') },
            { label: 'Farm', className: 'fp-link-farm', onClick: goFarm },
            { label: 'Ranks', className: 'fp-link-ranks', onClick: goRanks },
            { label: 'Market', className: 'fp-link-market', onClick: goMarket },
            { label: 'Shop', className: 'fp-link-shop', onClick: goShop },
            { label: 'Token', className: 'fp-link-token', onClick: goToken },
            { label: 'Whitepaper', className: 'fp-link-wp', current: true, onClick: () => scrollTo('wp-top') },
          ]}
        />
      </div>

      {/* ------------------------------------------------------------------ the cover */}
      <section className="cp-hero tk-hero wp-hero" id="wp-top">
        <div className="fp-art" aria-hidden="true">
          <div className="fp-art-m">
            <div className="fp-art-kb" style={{ backgroundImage: `url(${ART.hero})` }} />
          </div>
        </div>
        <div className="fp-rays" aria-hidden="true" />
        <div className="cp-wash" aria-hidden="true" />
        <Embers />
        <div className="cp-hero-in">
          <div className="cp-hero-copy">
            <nav className="cp-crumbs" aria-label="Where you are">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  toFront(null);
                }}
              >
                SolRift
              </a>
              <span aria-hidden="true">/</span>
              <b>Whitepaper</b>
            </nav>
            <p className="cp-role">Edition {EDITION.number} · {EDITION.date}</p>
            <h1 className="cp-name wp-title">
              <em>Whitepaper</em>
            </h1>
            <p className="cp-tagline">SolRift and the $SOLRIFT token</p>
            <p className="cp-lead">
              A voxel MMORPG in your browser, and the token that lets what you earn in it leave the game. How the world works, how the economy is kept honest, and where it is going.
            </p>
            <ul className="cp-badges" aria-label="The paper">
              <li>{CHAPTERS.length} chapters</li>
              <li>Game version {GAME_VERSION}</li>
              <li>Solana</li>
            </ul>
            <div className="cp-actions">
              <button className="fp-play fp-px" onClick={() => scrollTo('wp-abstract')}>
                <span>
                  <i aria-hidden="true" />
                  Start reading
                </span>
              </button>
              <button className="fp-ghost fp-px" onClick={() => window.print()}>
                <span>Save as PDF</span>
              </button>
            </div>
          </div>
          <figure className="wp-cover fp-px" aria-hidden="true">
            <i className="tk-halo" />
            <div className="wp-cover-in">
              <img src="/art/solrift-token-logo.png" alt="" draggable={false} />
              <b>SOLRIFT</b>
              <span>Whitepaper</span>
              <em>Edition {EDITION.number}</em>
            </div>
          </figure>
        </div>
      </section>

      <main className="fp-below">
        <div className="fp-orbs" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>

        {/* ---------------------------------------------------------------- the figures */}
        <div className="wp-figs-wrap">
          <Reveal as="section" className="wp-figs fp-px">
            <ul aria-label="SolRift in numbers">
              <Figure to={CLASS_IDS.length} label="Classes" note="Warrior, Mage, Ranger" />
              <Figure to={CLASS_LEVELS.max} label="Class levels" note="Each class, 1 to 30" />
              <Figure to={110} label="Biomes" note="In the World Beyond" />
              <Figure to={REALM_DEEDS.length} label="Achievements" note="Each paid in tiers" />
              <Figure to={OUTFITS.length} label="Outfits" note="Looks only, never power" />
            </ul>
          </Reveal>
        </div>

        <div className="wp-shell">
          {/* -------------------------------------------------------------- the contents */}
          <aside className="wp-toc" aria-label="Contents" data-no-play>
            <p>Contents</p>
            <ol>
              {CHAPTERS.map((c, i) => (
                <li key={c.id} className={here === c.id ? 'on' : ''}>
                  <button type="button" aria-current={here === c.id ? 'location' : undefined} onClick={() => scrollTo(c.id)}>
                    <b>{String(i + 1).padStart(2, '0')}</b>
                    {c.title}
                  </button>
                </li>
              ))}
            </ol>
            <div className="wp-read" aria-hidden="true">
              <i style={{ transform: `scaleX(${pct})` }} />
            </div>
            <div className="wp-toc-links">
              <button type="button" onClick={goToken}>
                The token page
              </button>
              <button type="button" onClick={() => window.print()}>
                Save as PDF
              </button>
            </div>
          </aside>

          <div className="wp-doc" id="wp-doc">
            {/* ------------------------------------------------------------ 1 abstract */}
            <Chapter n={1} id="wp-abstract" kicker="In short" title={<>The <em>abstract</em></>}>
              <p className="wp-lede">
                SolRift is a free, multiplayer voxel adventure that runs in a browser tab: no download, no install. You sign in with a Solana wallet, pick a class, and step into a hand-built realm of castles, villages, vaults and dungeons set inside an endless procedural planet.
              </p>
              <p>
                Most games keep everything a player earns locked inside the game. SolRift keeps two kinds of value apart. <b>Auren</b> is the everyday coin of the realm: plentiful, earned from monsters and quests, spent on gear and repairs, and it never leaves the game. <b>$SOLRIFT</b> is a Solana token paid out from a fixed daily pool for real achievements (deeds, dungeon clears, daily bounties) and spent on the things worth owning: keys to the deep, cosmetic outfits, more room for heroes and stash, and the Auction House. It can be sent to your own wallet and swapped on a Solana exchange.
              </p>
              <ul className="wp-pillars">
                <li>
                  <b>Free to play</b>
                  <span>Nothing that makes a hero stronger is sold for money.</span>
                </li>
                <li>
                  <b>A fixed pool, not a printer</b>
                  <span>Rewards come from a daily pool with per-wallet caps. When it is dry, it is dry.</span>
                </li>
                <li>
                  <b>A closed loop</b>
                  <span>What players spend in the game goes back to the treasury that funds later rewards.</span>
                </li>
                <li>
                  <b>You keep the keys</b>
                  <span>Login is a signature, never custody. Your tokens are yours, on-chain.</span>
                </li>
              </ul>
              <Note title="How to read this paper" tone="violet">
                Each part of the plan is marked <i className="wp-chip live">Live</i>, <i className="wp-chip next">Next</i> or <i className="wp-chip">Planned</i>. The numbers in the parameters chapter are read from the game server, so they are always the ones the game uses. Where something is not decided or not public yet, this paper says so.
              </Note>
            </Chapter>

            {/* ------------------------------------------------------------ 2 vision */}
            <Chapter n={2} id="wp-vision" kicker="Why we are building it" title={<>Vision and <em>principles</em></>}>
              <p className="wp-lede">A game first. The token exists because it makes the game better, not the other way round.</p>
              <div className="wp-cols">
                <div>
                  <h3>What we want</h3>
                  <p>An MMO-sized world that anyone can open from a link: friends join in seconds, heroes and items belong to the player, and effort in the game can be worth something outside it, without the game turning into a job or a casino.</p>
                </div>
                <div>
                  <h3>What we refuse</h3>
                  <p>Pay-to-win. Paid loot boxes or any paid randomness. Printing a token faster than the game can use it. Holding a player&apos;s keys. Making a player buy a token before they can have fun.</p>
                </div>
              </div>
              <h3 className="wp-h3">The rules we keep</h3>
              <ol className="wp-rules">
                <li>
                  <b>Free to play, forever.</b> The whole game is open to anyone with a browser. A wallet adds a persistent identity and the token, not access.
                </li>
                <li>
                  <b>Nothing paid is random.</b> Everything sold for $SOLRIFT is a known item at a known price. There are no paid loot boxes.
                </li>
                <li>
                  <b>Spend for style and convenience, not for power.</b> Outfits change how a hero looks and nothing else. Slots, stash tabs and keys save time and room; none of them make a hero stronger.
                </li>
                <li>
                  <b>The server decides.</b> Combat, loot, rewards and money are computed on the game server. The browser only shows and asks.
                </li>
                <li>
                  <b>Progress stays in the game&apos;s save.</b> Inventories and world edits are normal saves; only value worth owning is a token on-chain.
                </li>
              </ol>
            </Chapter>

            {/* ------------------------------------------------------------ 3 game */}
            <Chapter n={3} id="wp-game" kicker="What you do" title={<>The <em>game</em></>}>
              <p className="wp-lede">A voxel world you can mine, build, craft and fight in, with the structure of an MMO on top: classes, quests, dungeons and expansions.</p>
              <p>
                SolRift is built in the voxel-sandbox tradition: infinite terrain made from a seed, blocks you can place and break, tools, farming, furnaces, day and night, weather and mobs. On top of that it adds what makes an MMO: a class you grow, a story and quest-givers, instanced dungeons with bosses, a shared Auction House and leaderboards. It runs entirely in the browser, with the whole world drawn by a custom engine.
              </p>
              <h3 className="wp-h3">Three classes</h3>
              <div className="wp-classes">
                {CLASS_IDS.map((id) => {
                  const c = CLASSES[id];
                  return (
                    <Reveal key={id} className="wp-class fp-px" style={{ '--k': c.color } as CSSProperties}>
                      <small>{c.role}</small>
                      <h4>{c.name}</h4>
                      <em>{c.tagline}</em>
                      <p>{c.description}</p>
                      <span>
                        Fuelled by <b style={{ color: c.resource.color }}>{c.resource.name}</b>
                      </span>
                    </Reveal>
                  );
                })}
              </div>
              <p className="wp-small">A class never locks anything: every hero mines, builds, crafts and explores. A class changes how hard you hit with each kind of damage, how much you take, how fast you move, and what your abilities cost.</p>
              <h3 className="wp-h3">Dungeons, bosses, expansions</h3>
              <p>
                The first expansion, <b>Embers of the Hollow King</b>, adds the Hollow Deep: a dungeon of cages, gates and a colossus at the end that a party can bring down. SolRift grows the way an MMO does, in released chapters. Each expansion brings its own zones, bosses and instances, and the game announces only what is playable.
              </p>
            </Chapter>

            {/* ------------------------------------------------------------ 4 world */}
            <Chapter n={4} id="wp-world" kicker="Where you do it" title={<>The <em>world</em></>}>
              <p className="wp-lede">An endless procedural planet, with a hand-built realm of towns, castles and vaults set into it.</p>
              <div className="wp-twin">
                <div className="wp-card fp-px">
                  <small>The planet</small>
                  <h3>The World Beyond</h3>
                  <p>A world made from a seed, the same for everyone who uses it: 110 biomes, ten signature realms, a layered underground of caverns and abysses, and 35 kinds of places to find, from ruins to temples. A Codex records what a traveller discovers.</p>
                </div>
                <div className="wp-card fp-px gold">
                  <small>The realm</small>
                  <h3>The online Adventure</h3>
                  <p>
                    The multiplayer map is built by hand: the castle of <b>Dawnwatch</b> at the middle of the world, {OUTPOSTS.length} outposts a walk away (
                    {OUTPOSTS.map((o) => o.name).join(', ')}), {VAULTS.length} vaults under the ground, and an ancient portal at the end of the road that leads to the Hollow Deep. Quest-givers in each of them tell a story that walks from one place to the next.
                  </p>
                </div>
              </div>
              <ul className="wp-places" aria-label="The places of the realm">
                {OUTPOSTS.map((o) => (
                  <li key={o.id}>
                    <b>{o.name}</b>
                    <span>{o.id === 'ashbrook' ? 'A walled pale town, where the story begins' : o.id === 'greykeep' ? 'A castle on the far south-east corner' : 'A small village with its own workshop and quest-givers'}</span>
                  </li>
                ))}
              </ul>
              <Note title="Every town has a workshop" tone="green">
                Each village, town and castle has a row of crafting tables and furnaces, so a crowd has room to craft and nobody has to carry their own.
              </Note>
            </Chapter>

            {/* ------------------------------------------------------------ 5 progression */}
            <Chapter n={5} id="wp-progress" kicker="How a hero grows" title={<>Progression and <em>achievements</em></>}>
              <p className="wp-lede">Experience and levels, class levels to 30, a quest log, daily bounties, and {REALM_DEEDS.length} achievements that are the first thing the token pays for.</p>
              <ul className="wp-steps">
                <li>
                  <b>1</b>
                  <h4>Level up</h4>
                  <p>Automatic experience from play raises your level. A class level (1 to {CLASS_LEVELS.max}) is earned from kills and quests and unlocks the abilities of your class.</p>
                </li>
                <li>
                  <b>2</b>
                  <h4>Follow the story</h4>
                  <p>Quest-givers in the outposts send you from town to town, to the vaults, and in time to the Hollow Deep.</p>
                </li>
                <li>
                  <b>3</b>
                  <h4>Win deeds</h4>
                  <p>Each of the {REALM_DEEDS.length} achievements has a tier from Bronze to Mythic. It is won once per character, kept with it, and checked by the server.</p>
                </li>
                <li>
                  <b>4</b>
                  <h4>Come back daily</h4>
                  <p>Three bounties a day (easy, medium, hard), the same for everyone, and a daily check-in that can send a hero out to farm while you are away.</p>
                </li>
              </ul>
              <div className="tk-tiers wp-tiers" aria-label="Achievement tiers">
                {ACH_TIER_ORDER.map((t) => (
                  <span key={t} className={`tk-tier ${t}`}>
                    {ACH_TIERS[t].name}
                    <small>{REALM_DEEDS.filter((a) => a.tier === t).length} deeds</small>
                    <small className="tk-pays">{live && info ? `+${info.tiers[t].toLocaleString()} $SOLRIFT` : 'reward set at launch'}</small>
                  </span>
                ))}
              </div>
              <Note title="Planned" tone="violet">
                Crafting professions (gathering, recipes, masterwork gear) and seasons with ladders and their own reward pools are designed and on the roadmap. They are not part of the game yet.
              </Note>
            </Chapter>

            {/* ------------------------------------------------------------ 6 economy */}
            <Chapter n={6} id="wp-economy" kicker="The design" title={<>Two currencies, two <em>jobs</em></>}>
              <p className="wp-lede">One currency to keep the world moving, one to keep what you earned.</p>
              <div className="wp-compare" role="table" aria-label="Auren and $SOLRIFT compared">
                <div className="wp-row head" role="row">
                  <span role="columnheader" />
                  <span role="columnheader">Auren</span>
                  <span role="columnheader" className="gold">
                    $SOLRIFT
                  </span>
                </div>
                {(
                  [
                    ['What it is', 'The in-game coin', 'A Solana SPL token'],
                    ['Where it comes from', 'Monsters and quests', 'A fixed daily pool: achievements, clears, bounties, and sales to other players'],
                    ['Supply', 'Plentiful, always', 'Limited by the daily pool and per-wallet caps'],
                    ['What it buys', 'Gear, food, repairs, Auction House', 'Keys, outfits, hero slots, stash tabs, Auction House'],
                    ['Can it leave the game?', 'No', 'Yes: withdraw to your own wallet'],
                    ['Where it is held', 'In your save', 'In your balance, then in your wallet'],
                  ] as const
                ).map(([k, a, b]) => (
                  <div className="wp-row" role="row" key={k}>
                    <span role="rowheader">{k}</span>
                    <span role="cell">{a}</span>
                    <span role="cell" className="gold">
                      {b}
                    </span>
                  </div>
                ))}
              </div>
              <p>
                The split is deliberate. If one coin did both jobs, the game would have to choose between being generous (so play feels good, and the coin floods) and being strict (so the coin holds its worth, and play feels like a chore). With two, Auren can flow freely while $SOLRIFT stays scarce and tied to achievements that are hard to fake.
              </p>
            </Chapter>

            {/* ------------------------------------------------------------ 7 the token */}
            <Chapter n={7} id="wp-token" kicker="The coin" title={<>The <em>$SOLRIFT</em> token</>}>
              <p className="wp-lede">A utility token for use in SolRift: earned by playing, spent on things worth owning, and yours to take out.</p>
              <div className="wp-facts fp-px">
                <dl>
                  {facts.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <p className="wp-small">
                The mint, the supply and the decimals are read from the game server and the chain, so this page and the game cannot disagree. The distribution of the supply is not part of this edition and will be added in a later one. <b>The one official address is the one shown here and on the token page.</b>
              </p>

              <h3 className="wp-h3">How it is earned</h3>
              <ul className="wp-grid">
                {earnings.map((u, i) => (
                  <Reveal as="li" key={u.id} delay={i * 0.03} className={`wp-item ${u.stage}`}>
                    <div>
                      <span className="tk-tag">{u.how}</span>
                      <span className={`tk-stage ${u.stage}`}>{STAGE_LABEL[u.stage]}</span>
                    </div>
                    <h4>{u.title}</h4>
                    <p>{u.text}</p>
                  </Reveal>
                ))}
              </ul>

              <h3 className="wp-h3">What it is spent on</h3>
              <ul className="wp-grid">
                {utilities.map((u, i) => (
                  <Reveal as="li" key={u.id} delay={i * 0.03} className={`wp-item ${u.stage}`}>
                    <div>
                      <span className="tk-tag">{u.tag}</span>
                      <span className={`tk-stage ${u.stage}`}>{STAGE_LABEL[u.stage]}</span>
                    </div>
                    <h4>{u.title}</h4>
                    <p>{u.text}</p>
                  </Reveal>
                ))}
              </ul>
            </Chapter>

            {/* ------------------------------------------------------------ 8 flow */}
            <Chapter n={8} id="wp-flow" kicker="Where it goes" title={<>How the tokens <em>flow</em></>}>
              <p className="wp-lede">A closed loop with one door in it: the withdrawal.</p>
              <figure className="wp-diagram" aria-label="The flow of $SOLRIFT: treasury pays the reward pool to players, players spend it back to the treasury, or withdraw it to their wallet">
                <div className="wp-flow">
                  <div className="wp-node">
                    <small>1</small>
                    <b>Treasury</b>
                    <span>Holds the tokens that back every balance and fund the pool</span>
                  </div>
                  <i className="wp-arrow" aria-hidden="true">
                    <em>daily pool</em>
                  </i>
                  <div className="wp-node hot">
                    <small>2</small>
                    <b>Players</b>
                    <span>Earn by achievements, clears and bounties, within caps</span>
                  </div>
                  <i className="wp-arrow" aria-hidden="true">
                    <em>spend</em>
                  </i>
                  <div className="wp-node">
                    <small>3</small>
                    <b>The game</b>
                    <span>Keys, outfits, slots, stash tabs, the house&apos;s cut</span>
                  </div>
                </div>
                <div className="wp-return" aria-hidden="true">
                  <span>What is spent stays in the treasury and funds later rewards</span>
                </div>
                <div className="wp-exit">
                  <div className="wp-node out">
                    <small>Exit</small>
                    <b>Your wallet</b>
                    <span>Withdraw to your own Solana wallet, then swap for SOL or USDC on an exchange</span>
                  </div>
                </div>
              </figure>
              <div className="wp-cols">
                <div>
                  <h3>A balance is a claim</h3>
                  <p>What you earn shows as a balance kept with your account. Tokens only leave the treasury when you withdraw them; until then your balance is a claim on it.</p>
                </div>
                <div>
                  <h3>Spending is not emission</h3>
                  <p>When you buy something with $SOLRIFT, the game records a spend and the tokens simply stay in the treasury. A spend never counts against the daily pool or anyone&apos;s reward cap, and nothing is burned on-chain.</p>
                </div>
              </div>
              {live && info && (
                <div className="wp-live" aria-label="Live totals">
                  <div>
                    <b>{info.pool.paidToday.toLocaleString()}</b>
                    <span>paid today</span>
                  </div>
                  <div>
                    <b>{info.pool.paidTotal.toLocaleString()}</b>
                    <span>paid in total</span>
                  </div>
                  <div>
                    <b>{info.pool.spentTotal.toLocaleString()}</b>
                    <span>spent in the game</span>
                  </div>
                  <div>
                    <b>{info.pool.withdrawnTotal.toLocaleString()}</b>
                    <span>withdrawn to wallets</span>
                  </div>
                </div>
              )}
              <h3 className="wp-h3">From coin to cash</h3>
              <ol className="wp-cash">
                <li>
                  <b>Earn</b>
                  <span>Play. Your $SOLRIFT balance builds up with your account.</span>
                </li>
                <li>
                  <b>Withdraw</b>
                  <span>Send it to the Solana wallet you sign in with.</span>
                </li>
                <li>
                  <b>Swap</b>
                  <span>Exchange it for SOL or a stablecoin on a Solana exchange, at that moment&apos;s market price.</span>
                </li>
                <li>
                  <b>Cash out</b>
                  <span>Move it to an exchange of your choice and sell it for your own currency.</span>
                </li>
              </ol>
            </Chapter>

            {/* ------------------------------------------------------------ 9 parameters */}
            <Chapter n={9} id="wp-params" kicker="The numbers" title={<>The <em>parameters</em></>}>
              <p className="wp-lede">The limits that keep earning worth something, set on the server and shown here as the game uses them.</p>
              <div className="wp-table fp-px" role="table" aria-label="The parameters of the token economy">
                {params.map(([k, v, why]) => (
                  <div className="wp-trow" role="row" key={k}>
                    <span role="rowheader">{k}</span>
                    <b role="cell">{v}</b>
                    <p role="cell">{why}</p>
                  </div>
                ))}
              </div>
              <p className="wp-small">These can be tuned as the game grows and as we learn how people play. A change to a limit is shown here the moment it is made.</p>
            </Chapter>

            {/* ------------------------------------------------------------ 10 fair play */}
            <Chapter n={10} id="wp-fair" kicker="Keeping it honest" title={<>Fair <em>play</em></>}>
              <p className="wp-lede">A reward is only worth something if it is hard to fake.</p>
              <ul className="wp-grid two">
                {FAIR_PLAY.map(([t, text]) => (
                  <Reveal as="li" key={t} className="wp-item">
                    <h4>{t}</h4>
                    <p>{text}</p>
                  </Reveal>
                ))}
                <Reveal as="li" className="wp-item">
                  <h4>One reward per deed, per wallet</h4>
                  <p>An achievement pays once per wallet, not once per hero: a character that is deleted and made again cannot win it twice.</p>
                </Reveal>
                <Reveal as="li" className="wp-item">
                  <h4>Only honest play pays</h4>
                  <p>Nothing is paid in creative mode, in admin mode, or on a server with cheats on. Rewards go only to a signed-in wallet, and only to those who took part in a fight.</p>
                </Reveal>
                <Reveal as="li" className="wp-item">
                  <h4>Server bots</h4>
                  <p>
                    The game server runs a few bots, characters that walk about and chat so that a quiet server is not an empty one. They are counted in the
                    number of players online. They are guests: they have no wallet, earn no $SOLRIFT, win no achievements, never appear on a leaderboard
                    and cannot trade. They step aside as real players arrive, and asked whether they are bots, they say so.
                  </p>
                </Reveal>
              </ul>
            </Chapter>

            {/* ------------------------------------------------------------ 11 tech */}
            <Chapter n={11} id="wp-tech" kicker="Under the hood" title={<>Technology and <em>security</em></>}>
              <p className="wp-lede">Built to run in a browser, to resist cheating, and never to hold your keys.</p>
              <ul className="wp-stack">
                <li>
                  <small>Client</small>
                  <b>Next.js · React · Three.js</b>
                  <span>A custom voxel engine with greedy meshing, with chunks generated and meshed in Web Workers.</span>
                </li>
                <li>
                  <small>Server</small>
                  <b>Authoritative Node server</b>
                  <span>WebSocket rooms where the server owns all state: positions, combat, loot, rewards and money.</span>
                </li>
                <li>
                  <small>Sign-in</small>
                  <b>Sign-In With Solana</b>
                  <span>You prove you own a wallet with a signature. No password, no custody.</span>
                </li>
                <li>
                  <small>Token</small>
                  <b>SPL token on Solana</b>
                  <span>Withdrawals are real on-chain transfers from the treasury to your wallet.</span>
                </li>
                <li>
                  <small>Saves</small>
                  <b>SQL database</b>
                  <span>Characters, balances and a ledger of every token movement, written in single transactions.</span>
                </li>
                <li>
                  <small>Tests</small>
                  <b>Tested end to end</b>
                  <span>Unit and integration tests, headless browser tests, and a load test with 100 clients.</span>
                </li>
              </ul>
              <div className="wp-cols">
                <div>
                  <h3>Custody</h3>
                  <p>We never hold player private keys. Your wallet is your account; the game only ever asks you to sign a message to log in. SolRift will never ask for your seed phrase.</p>
                </div>
                <div>
                  <h3>A ledger of everything</h3>
                  <p>Every reward, spend, sale, fee and withdrawal is a row in a ledger, and each can only happen once. A purchase and the item it gives are written together or not at all, so tokens cannot be lost between the two.</p>
                </div>
              </div>
            </Chapter>

            {/* ------------------------------------------------------------ 12 roadmap */}
            <Chapter n={12} id="wp-road" kicker="Where we are" title={<>The <em>roadmap</em></>}>
              <p className="wp-lede">In order. The first step is already how the game works.</p>
              <ol className="wp-road">
                {roadmap.map((r, i) => (
                  <Reveal as="li" key={r.title} delay={i * 0.04} className={r.stage}>
                    <span className="wp-dot" aria-hidden="true" />
                    <span className={`tk-stage ${r.stage}`}>{STAGE_LABEL[r.stage]}</span>
                    <h4>{r.title}</h4>
                    <p>{r.text}</p>
                  </Reveal>
                ))}
              </ol>
            </Chapter>

            {/* ------------------------------------------------------------ 13 risks */}
            <Chapter n={13} id="wp-risk" kicker="Please read" title={<>Risks and <em>disclaimer</em></>}>
              <p className="wp-lede">This is a description of a game and its token. It is not an offer, and it is not advice.</p>
              <ul className="wp-risks">
                <li>
                  <b>Not an investment.</b> $SOLRIFT is a utility token for use in SolRift. Nothing here promises a price, a return or any income from playing.
                </li>
                <li>
                  <b>The market sets the price.</b> Once it is in your wallet it is a normal Solana token. Its price is set by the people who trade it, can go down as well as up, and can fall to nothing.
                </li>
                <li>
                  <b>Rewards change.</b> What the game pays depends on the daily pool, on how many people play, and on the parameters, which may be tuned. The plan will change as the game does.
                </li>
                <li>
                  <b>Software has bugs.</b> The game, the server and the chain can fail. Withdrawals depend on the treasury being funded, and may be closed to protect it.
                </li>
                <li>
                  <b>Rules differ by country.</b> Tax and the law on tokens vary by place. What you earn and what you do with it is for you to check.
                </li>
                <li>
                  <b>Scams copy us.</b> Only the address on this site is official. Anyone who messages you with another one, or asks for your seed phrase, is a scam.
                </li>
              </ul>
              <p className="wp-small">Edition {EDITION.number}, {EDITION.date}, written for game version {GAME_VERSION}. This paper describes how the game works and what is planned; where the two differ, the game server and the token page show what is true today.</p>
            </Chapter>
          </div>
        </div>

        <section className="fp-sec fp-end">
          <Reveal>
            <h2>
              Step through the <em>rift</em>
            </h2>
            <p>Free in your browser. Sign in with your Solana wallet and your adventure is yours.</p>
            <span className="fp-glow">
              <button className="fp-play fp-px" onClick={play}>
                <span>
                  <i aria-hidden="true" />
                  Play SolRift
                </span>
              </button>
            </span>
          </Reveal>
        </section>

        <footer className="fp-foot" data-no-play>
          <b>SolRift</b>
          <span>A voxel world in your browser, powered by Solana. Version {GAME_VERSION}.</span>
        </footer>
      </main>
    </div>
  );
}
