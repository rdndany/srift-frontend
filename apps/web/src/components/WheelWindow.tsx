'use client';

import { useEffect, useState } from 'react';
import { WHEEL_COLORS, WHEEL_EVERY_SEC, WHEEL_MAX_BET, WHEEL_MIN_BET, WHEEL_NUMBERS } from '@solrift/shared';
import { useUi } from '../ui/store';
import { CoinIcon } from './ShopUI';
import './wheelWindow.css';

/** Quick amounts under the box. The last one is everything you carry, up to the limit. */
const QUICK = [100, 1_000, 10_000] as const;

/** Dark writing on the pale paints (yellow, green), light writing on the rest. */
const inkOn = (n: number): string => (n === 1 || n === 3 ? '#1c1408' : '#fff6e0');

export function WheelWindow() {
  const wheel = useUi((s) => s.wheel);
  const note = useUi((s) => s.wheelNote);
  const coins = useUi((s) => s.coins);
  const api = useUi((s) => s.api);
  const [num, setNum] = useState<number>(1);
  const [stake, setStake] = useState('');
  const [left, setLeft] = useState(0);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (!wheel?.spinning) {
      setHold(false);
      return;
    }
    setHold(true);
    const id = window.setTimeout(() => {
      setHold(false);
      useUi.setState((s) => (s.wheel?.spinning ? { wheel: { ...s.wheel, spinning: false, wait: WHEEL_EVERY_SEC, bets: [] } } : s));
    }, 6000);
    return () => window.clearTimeout(id);
  }, [wheel]);
  useEffect(() => {
    if (!wheel) return;
    setLeft(wheel.spinning ? 0 : wheel.wait);
    if (wheel.spinning) return;
    const start = wheel.wait;
    const t0 = Date.now();
    const id = window.setInterval(() => setLeft(Math.max(0, start - (Date.now() - t0) / 1000)), 200);
    return () => window.clearInterval(id);
  }, [wheel]);
  if (!wheel || !api) return null;
  const busy = hold;
  const amount = Number(stake);
  const typed = Number.isInteger(amount) && amount >= WHEEL_MIN_BET && amount <= WHEEL_MAX_BET;
  const canBet = typed && amount <= coins && !busy;
  const pay = typed ? amount + amount * num : 0;
  const put = (n: number): void => setStake(String(Math.max(WHEEL_MIN_BET, Math.min(WHEEL_MAX_BET, Math.floor(n)))));
  const bank = Math.min(coins, WHEEL_MAX_BET);
  const total = wheel.bets.reduce((sum, b) => sum + b.amount, 0);
  const fill = busy ? 1 : Math.max(0, Math.min(1, 1 - left / WHEEL_EVERY_SEC));
  const message = busy
    ? 'The wheel is turning.'
    : (note ?? (typed ? (amount > coins ? 'You do not have that much Auren.' : `${amount.toLocaleString('en-US')} on ${num}× comes back as ${pay.toLocaleString('en-US')} if it stops there.`) : 'Pick a number and type how much Auren to put on it.'));
  const bad = !busy && !note && typed && amount > coins;

  return (
    <div id="wheel-layer" data-testid="wheel-window" onMouseDown={(e) => e.target === e.currentTarget && api.wheelClose()} onContextMenu={(e) => e.preventDefault()}>
      <div className="log-card party-card ww-frame" role="dialog" aria-label="Town wheel" onMouseDown={(e) => e.stopPropagation()}>
        <div className="title">Town wheel</div>
        <button className="wow-close" onClick={() => api.wheelClose()} aria-label="Close">
          &times;
        </button>

        <div className="ww-top">
          <div className="ww-purse" title="Auren">
            <span>Your Auren</span>
            <b>
              <CoinIcon size={20} />
              {coins.toLocaleString('en-US')}
            </b>
          </div>
          <div className={`ww-clock${busy ? ' turning' : ''}`}>
            <span>{busy ? 'The wheel is turning' : `Spins in ${Math.ceil(left)}s`}</span>
            <i>
              <u style={{ width: `${Math.round(fill * 100)}%` }} />
            </i>
          </div>
        </div>

        <div className="ww-body">
          <div className="wow-head">Pick a number</div>
          <div className="ww-nums" role="radiogroup" aria-label="Number">
            {WHEEL_NUMBERS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={num === n}
                className={`ww-num${num === n ? ' on' : ''}`}
                style={{ ['--acc' as string]: WHEEL_COLORS[n], ['--ink' as string]: inkOn(n) }}
                disabled={busy}
                onClick={() => setNum(n)}
              >
                <span className="ww-plate">{n}<em>×</em></span>
                <small>pays {n + 1}×</small>
              </button>
            ))}
          </div>

          <div className="wow-head">Your stake</div>
          <form
            className="ww-bets"
            onSubmit={(e) => {
              e.preventDefault();
              if (canBet) api.wheelBet(amount, num);
            }}
          >
            <div className="ww-field">
              <CoinIcon size={18} />
              <input
                inputMode="numeric"
                autoComplete="off"
                placeholder="Amount"
                maxLength={7}
                value={stake}
                disabled={busy}
                aria-label="Stake in Auren"
                onChange={(e) => setStake(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''))}
                onKeyDown={(e) => e.stopPropagation()}
              />
            </div>
            <button type="submit" className="ww-bet" disabled={!canBet}>
              Bet
            </button>
          </form>
          <div className="ww-quick">
            {QUICK.map((q) => (
              <button key={q} type="button" disabled={busy || coins < WHEEL_MIN_BET} onClick={() => put(q)}>
                {q >= 1000 ? `${q / 1000}K` : q}
              </button>
            ))}
            <button type="button" disabled={busy || bank < WHEEL_MIN_BET} onClick={() => put(bank)}>
              Max
            </button>
          </div>

          <div className="ww-well">
            <div className="ww-row">
              <span>This spin</span>
              {wheel.bets.length === 0 ? (
                <em>Nothing yet</em>
              ) : (
                <>
                  {wheel.bets.map((b) => (
                    <b key={b.mult} style={{ ['--acc' as string]: WHEEL_COLORS[b.mult], ['--ink' as string]: inkOn(b.mult) }}>
                      {b.mult}× <small>{b.amount.toLocaleString('en-US')}</small>
                    </b>
                  ))}
                  {wheel.bets.length > 1 && <em>{total.toLocaleString('en-US')} in all</em>}
                </>
              )}
            </div>
            <div className="ww-row">
              <span>Last spins</span>
              {wheel.history.length === 0 ? (
                <em>None yet</em>
              ) : (
                wheel.history.map((m, i) => (
                  <i key={`${i}-${m}`} style={{ ['--acc' as string]: WHEEL_COLORS[m], ['--ink' as string]: inkOn(m) }}>
                    {m}
                  </i>
                ))
              )}
            </div>
          </div>

          <p className={`ww-result${bad ? ' bad' : ''}`}>{message}</p>
        </div>
      </div>
    </div>
  );
}
