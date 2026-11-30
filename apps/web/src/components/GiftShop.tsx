'use client';

import { useEffect, useState } from 'react';
import { useUi } from '../ui/store';
import { useTokenAmount } from './TokenPurse';

/** A wrapped gift in the same blocky style as the coin and the $SOLRIFT gem: a lid with a gold ribbon and a bow. */
const GIFT_ROWS = [
  '...OOO..OOO...',
  '..OYYYOOYYYO..',
  '..OYyYYYYyYO..',
  '...OYYYYYYO...',
  '.OOOOOYYOOOOO.',
  'OLLRRRYYRRRRRO',
  'ORRRRRYYRRRRRO',
  'OOOOOOYYOOOOOO',
  '.ORRRRYYRRRRO.',
  '.ORRRRYYRRRRO.',
  '.ORRRRYYRRRrO.',
  '.OrrrrYYrrrrO.',
  '..OOOOOOOOOO..',
];
const GIFT_COLORS: Record<string, string> = { O: '#2b0c0c', R: '#e0453f', L: '#ff8a78', r: '#a82822', Y: '#ffd45e', y: '#c28a22' };
const GIFT_PIXELS = GIFT_ROWS.flatMap((row, y) => [...row].flatMap((c, x) => (GIFT_COLORS[c] ? [{ x, y, fill: GIFT_COLORS[c] }] : [])));

export function GiftIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={Math.round((size * 13) / 14)} viewBox="0 0 14 13" shapeRendering="crispEdges" aria-hidden="true">
      {GIFT_PIXELS.map((p) => (
        <rect key={`${p.x},${p.y}`} x={p.x} y={p.y} width={1} height={1} fill={p.fill} />
      ))}
    </svg>
  );
}

/** True while the mouse is free of the game (a window is open, the menu, a dialog, or the pointer was let go). */
function useCursorFree(): boolean {
  const [free, setFree] = useState(false);
  useEffect(() => {
    const sync = () => setFree(document.pointerLockElement === null);
    sync();
    document.addEventListener('pointerlockchange', sync);
    return () => document.removeEventListener('pointerlockchange', sync);
  }, []);
  return free;
}

/**
 * A gift on the left edge, in the multiplayer realm only, whenever the mouse is free (the inventory on E, the quest log, the menu...):
 * it opens the Shop window (see ShopWindow.tsx), where $SOLRIFT buys hero slots, stash tabs, keys and outfits. A red mark says
 * there is a $SOLRIFT balance to spend.
 */
export function GiftShop() {
  const screen = useUi((s) => s.screen);
  const spectating = useUi((s) => s.spectating);
  const online = useUi((s) => s.online);
  const shopOpen = useUi((s) => s.giftShopOpen);
  const api = useUi((s) => s.api);
  const cursor = useCursorFree();
  const balance = useTokenAmount();
  if (!online || !api || !cursor || spectating || shopOpen || screen === 'dead') return null;
  return (
    <button id="gift-shop" type="button" data-testid="gift-shop" aria-label="Open the Shop" title="The Shop: what $SOLRIFT buys" onClick={() => api.toggleGiftShop(true)}>
      <span className="gs-icon">
        <GiftIcon />
        {balance !== null && balance > 0 && <i className="gs-badge">!</i>}
      </span>
      <span className="gs-label">Shop</span>
    </button>
  );
}
