'use client';

import { useEffect, useState } from 'react';
import { WHEEL_COLORS, WHEEL_EVERY_SEC, WHEEL_MAX_BET, WHEEL_MIN_BET, WHEEL_NUMBERS } from '@solrift/shared';
import { useUi } from '../ui/store';
import './wheelWindow.css';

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
  return (
    <div id="wheel-layer" onMouseDown={(e) => e.target === e.currentTarget && api.wheelClose()} onContextMenu={(e) => e.preventDefault()}>
      <div id="wheel-window" role="dialog" aria-label="Town wheel" onMouseDown={(e) => e.stopPropagation()}>
        <h3>Town wheel</h3>
        <p className="ww-purse">
          You have {coins.toLocaleString('en-US')} Auren
          <span>{busy ? 'The wheel is turning' : `Spins in ${Math.ceil(left)}s`}</span>
        </p>
        <p className="ww-note">Put Auren on any numbers. A second stake on the same number is added to the first. You are paid only for the number it stops on.</p>
        <div className="ww-nums">
          {WHEEL_NUMBERS.map((n) => (
            <button key={n} className={num === n ? 'on' : ''} style={{ background: WHEEL_COLORS[n] }} disabled={busy} onClick={() => setNum(n)}>
              {n}×
            </button>
          ))}
        </div>
        <form
          className="ww-bets"
          onSubmit={(e) => {
            e.preventDefault();
            if (canBet) api.wheelBet(amount, num);
          }}
        >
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
          <button type="submit" disabled={!canBet}>
            Bet
          </button>
        </form>
        <div className="ww-row">
          <span>This spin</span>
          {wheel.bets.length === 0 ? (
            <em>Nothing yet</em>
          ) : (
            wheel.bets.map((b) => (
              <b key={b.mult} style={{ background: WHEEL_COLORS[b.mult], color: b.mult === 1 || b.mult === 3 ? '#1c1408' : '#f7f2e6' }}>
                {b.mult}× {b.amount.toLocaleString('en-US')}
              </b>
            ))
          )}
        </div>
        <div className="ww-row">
          <span>Last spins</span>
          {wheel.history.length === 0 ? (
            <em>None yet</em>
          ) : (
            wheel.history.map((m, i) => (
              <i key={`${i}-${m}`} style={{ background: WHEEL_COLORS[m], color: m === 1 || m === 3 ? '#1c1408' : '#f7f2e6' }}>
                {m}
              </i>
            ))
          )}
        </div>
        <p className="ww-result">
          {busy ? 'The wheel is turning.' : (note ?? (typed ? `${amount} on ${num}× comes back as ${pay.toLocaleString('en-US')} if it hits.` : 'Type how much Auren to put on the number.'))}
        </p>
        <button className="ww-close" onClick={() => api.wheelClose()}>
          Close
        </button>
      </div>
    </div>
  );
}
