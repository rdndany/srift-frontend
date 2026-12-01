'use client';

import { useEffect, useRef, useState } from 'react';
import { formatNote, type SatchelNote } from '@solrift/shared';
import { useUi } from '../ui/store';
import { GiftIcon } from './GiftShop';
import { TokenIcon } from './TokenPurse';
import './satchel.css';

/** A pouch from rows of letters, in the same blocky style as the gift and the $SOLRIFT gem. */
const POUCH_ROWS = [
  '....OOOO....',
  '...OtTTtO...',
  '....OttO....',
  '...OBBBBO...',
  '..OBBBBBBO..',
  '.OBBBssBBBO.',
  '.OBBBBBBBBO.',
  '.OBBBBBBBrO.',
  '.OBBBBBBrrO.',
  '..OrrrrrrO..',
  '...OOOOOO...',
];
const POUCH_COLORS: Record<string, string> = { O: '#2b1604', t: '#8a5a1c', T: '#f0c458', B: '#c98a3a', s: '#ffe9a4', r: '#8e5a1c' };
const POUCH_PIXELS = POUCH_ROWS.flatMap((row, y) => [...row].flatMap((c, x) => (POUCH_COLORS[c] ? [{ x, y, fill: POUCH_COLORS[c] }] : [])));

export function PouchIcon({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={Math.round((size * 11) / 12)} viewBox="0 0 12 11" shapeRendering="crispEdges" aria-hidden="true">
      {POUCH_PIXELS.map((p) => (
        <rect key={`${p.x},${p.y}`} x={p.x} y={p.y} width={1} height={1} fill={p.fill} />
      ))}
    </svg>
  );
}

/** A wait as text: 45s, 12m, 5h 20m. */
export function waitText(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  if (s < 90) return `${s}s`;
  if (s < 3600) return `${Math.ceil(s / 60)}m`;
  const h = Math.floor(s / 3600);
  return `${h}h ${Math.floor((s % 3600) / 60)}m`;
}

/** The clock of the satchel's countdowns (performance.now), ticking while there is something to count. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!active) return;
    setNow(performance.now());
    const id = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/**
 * The banking cast bar. The server says the cast's length and what was left when it sent it (in milliseconds); this runs it down on every frame by its
 * own clock, writing straight to the bar (no React render per frame), so it fills smoothly instead of stepping once a second. A later message does not
 * move the end unless it disagrees by more than a third of a second, so the bar never jumps back.
 */
export function BankCastBar({ cast, at, compact = false }: { cast: { total: number; left: number }; at: number; compact?: boolean }) {
  const fill = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const end = useRef(0);
  const total = Math.max(1, cast.total);
  const arrived = at + cast.left;
  if (end.current === 0 || Math.abs(arrived - end.current) > 330) end.current = arrived;

  useEffect(() => {
    let raf = 0;
    let shown = '';
    const frame = (): void => {
      const left = Math.max(0, end.current - performance.now());
      const k = Math.min(1, Math.max(0, 1 - left / total));
      if (fill.current) fill.current.style.transform = `scaleX(${k.toFixed(4)})`;
      const text = left > 0 ? `Banking... ${(left / 1000).toFixed(1)}s` : 'Banking...';
      if (label.current && text !== shown) {
        shown = text;
        label.current.textContent = text;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [total]);

  return (
    <div className={`bank-cast${compact ? ' compact' : ''}`} data-testid="bank-cast">
      <div ref={fill} className="bank-cast-fill" />
      <i className="bank-cast-icon">
        <PouchIcon size={compact ? 20 : 22} />
      </i>
      <span ref={label}>Banking...</span>
    </div>
  );
}

/** The cast bar on the screen while the Satchel window is shut, so a cast you walked away from the window for is still seen (a step or a blow stops it). */
export function BankCastHud() {
  const cast = useUi((s) => s.satchel?.cast ?? null);
  const at = useUi((s) => s.satchelAt);
  const open = useUi((s) => s.satchelOpen);
  if (!cast || open) return null;
  return (
    <div id="bank-cast-hud" data-testid="bank-cast-hud">
      <BankCastBar cast={cast} at={at} compact />
      <small>Stand still - a blow stops it</small>
    </div>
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

const total = (notes: SatchelNote[]): number => Math.round(notes.reduce((s, n) => s + n.amount, 0) * 1e6) / 1e6;

/** The pouch on the left edge, under the gift, while the mouse is free in the multiplayer realm: it opens the Satchel window. */
export function SatchelButton() {
  const screen = useUi((s) => s.screen);
  const spectating = useUi((s) => s.spectating);
  const online = useUi((s) => s.online);
  const open = useUi((s) => s.satchelOpen);
  const shopOpen = useUi((s) => s.giftShopOpen);
  const view = useUi((s) => s.satchel);
  const api = useUi((s) => s.api);
  const cursor = useCursorFree();
  if (!online || !api || !cursor || spectating || open || shopOpen || screen === 'dead') return null;
  const held = view?.notes.length ?? 0;
  return (
    <button id="satchel-btn" type="button" data-testid="satchel-btn" aria-label="Open the Satchel" title="The Satchel: your Token Notes" onClick={() => api.toggleSatchel(true)}>
      <span className="sb-icon">
        <PouchIcon />
        {held > 0 && <i className="sb-badge">{held}</i>}
      </span>
      <span className="sb-label">Satchel</span>
    </button>
  );
}

/**
 * The Satchel window, in the Shop's frame: the notes the monsters dropped, one card to a slot, and the button that banks them (adds their tokens to your
 * balance), from anywhere. Banking is a few seconds of standing still: a blow or a step away stops it, and it is shut for a few seconds after a fight. The server does all the deciding.
 */
export function SatchelWindow() {
  const open = useUi((s) => s.satchelOpen);
  const api = useUi((s) => s.api);
  const view = useUi((s) => s.satchel);
  const at = useUi((s) => s.satchelAt);
  const now = useNow(open && !!view && (view.notes.length > 0 || !!view.cast));
  if (!open || !api) return null;

  // (the clock ticks every quarter second, so a view that has just arrived is newer than it: never count back before the view was made)
  const gone = Math.max(0, (now - at) / 1000);
  const notes = view?.notes ?? [];
  const slots = view?.slots ?? 0;
  const cast = view?.cast ?? null;
  const fightLeft = Math.max(0, (view?.bankIn ?? 0) - gone);
  const ready = notes.filter((n) => n.lockLeft - gone <= 0);
  const sum = total(notes);
  const readySum = total(ready);
  const size = view?.size ?? 0;
  const empty = Math.max(0, slots - notes.length);
  const spent = Math.max(0, size - slots);

  const why = cast ? null : ready.length === 0 ? (notes.length === 0 ? 'You carry no Token Notes.' : 'Every note is still locked.') : fightLeft > 0 ? `You were in a fight: wait ${Math.ceil(fightLeft)}s to bank.` : null;

  return (
    <div id="satchel-window" data-testid="satchel-window" onContextMenu={(e) => e.preventDefault()}>
      <div className="log-card party-card sw-frame">
        <div className="title">
          <PouchIcon size={24} /> Satchel
        </div>
        <button className="wow-close" onClick={() => api.toggleSatchel(false)} aria-label="Close">
          &times;
        </button>

        <div className="sx-top">
          <p>
            Monsters drop Token Notes into your satchel. They only become part of your balance when you bank them here, and if a creature kills you, some of them fall. Each note you bank uses one slot of the satchel up for good, and when none is left it is used up.
          </p>
          <div className="sx-purse" data-testid="satchel-total" title="Worth this much $SOLRIFT once banked">
            <span>In your satchel</span>
            <b>
              <TokenIcon size={20} />
              {formatNote(sum)}
            </b>
          </div>
        </div>

        {slots === 0 && notes.length === 0 ? (
          <div className="sw-none" data-testid="satchel-none">
            <PouchIcon size={64} />
            <p>You have no satchel in use. A satchel is bought in the Shop with $SOLRIFT, has a number of slots for the notes that fall from monsters, and each note you bank uses one up.</p>
            <button
              type="button"
              className="quest-btn"
              onClick={() => {
                api.toggleSatchel(false);
                api.toggleGiftShop(true);
              }}
            >
              <GiftIcon size={18} /> Open the Shop
            </button>
          </div>
        ) : (
          <>
            <div className="sw-status">
              <span className={`sw-where${fightLeft > 0 ? '' : ' near'}`} data-testid="satchel-where">
                {fightLeft > 0 ? `In a fight: you can bank in ${Math.ceil(fightLeft)}s.` : 'You can bank your notes anywhere, standing still, away from a fight.'}
              </span>
              <span className="sw-count" data-testid="satchel-trips">
                {slots} of {size} slot{size === 1 ? '' : 's'} left{(view?.spare ?? 0) > 0 ? ` - ${view?.spare} more satchel${view?.spare === 1 ? '' : 's'} in stock` : ''}
              </span>
            </div>

            <div className="sw-grid" data-testid="satchel-notes">
              {notes.map((n) => {
                const lock = n.lockLeft - gone;
                const left = n.expireLeft - gone;
                return (
                  <div key={n.id} className={`sw-card${lock > 0 ? ' locked' : ''}`} data-testid="satchel-note" title={lock > 0 ? 'Taken from another hero: it cannot be banked yet' : 'Ready to bank'}>
                    <PouchIcon size={26} />
                    <b className="sw-amount">{formatNote(n.amount)}</b>
                    <span className="sw-state">{lock > 0 ? `locked ${waitText(lock)}` : `expires ${waitText(left)}`}</span>
                  </div>
                );
              })}
              {Array.from({ length: empty }, (_, i) => (
                <div key={`e${i}`} className="sw-card empty" aria-hidden>
                  <span>empty</span>
                </div>
              ))}
              {Array.from({ length: spent }, (_, i) => (
                <div key={`u${i}`} className="sw-card spent" title="Used up when a note was banked" aria-hidden>
                  <span>used</span>
                </div>
              ))}
            </div>

            <div className="sw-foot">
              {cast ? (
                <>
                  <BankCastBar cast={cast} at={at} />
                  <button type="button" className="quest-btn secondary" data-testid="bank-cancel" onClick={() => api.bank('cancel')}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <span className="sw-hint" data-testid="bank-why">
                    {why ?? `Banking ${ready.length} note${ready.length === 1 ? '' : 's'}: ${formatNote(readySum)} $SOLRIFT. It takes a few seconds, standing still.`}
                  </span>
                  <button type="button" className="quest-btn" data-testid="bank-notes" disabled={!!why} onClick={() => api.bank('start')}>
                    Bank notes
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
