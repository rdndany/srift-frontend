'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../auth/store';
import { adminAct, adminGet, type AdminAccount, type AdminAct, type AdminBan, type AdminPlayer, type AuditEntry, type Overview, type Sample, type ServerLogLine, type ServerNow, type WebChatLine } from '../admin/api';
import './admin.css';

type Tab = 'overview' | 'players' | 'accounts' | 'bans' | 'chat' | 'log' | 'audit';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'players', label: 'Players' },
  { id: 'accounts', label: 'Characters' },
  { id: 'bans', label: 'Bans' },
  { id: 'chat', label: 'Chat' },
  { id: 'log', label: 'Server log' },
  { id: 'audit', label: 'Audit log' },
];

const short = (w: string | null): string => (!w ? '' : w.length > 12 ? `${w.slice(0, 4)}...${w.slice(-4)}` : w);
const n0 = (n: number): string => Math.round(n).toLocaleString('en-US');
const when = (t: number): string => (t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never');
const ago = (t: number): string => {
  if (!t) return 'never';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 90) return `${s}s ago`;
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129_600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} d ago`;
};
const span = (sec: number): string => {
  const d = Math.floor(sec / 86_400);
  const h = Math.floor((sec % 86_400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m ${sec % 60}s`;
};

/** Polls `path` while the page is in view; keeps the last good answer. */
function usePoll<T>(path: string, ms: number, on = true): { data: T | null; error: string; reload: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    let live = true;
    const run = async () => {
      if (document.visibilityState !== 'visible') return;
      const r = await adminGet<T>(path);
      if (!live) return;
      if (r.ok) {
        setData(r.body);
        setError('');
      } else setError(r.error);
    };
    void run();
    const id = window.setInterval(() => void run(), ms);
    document.addEventListener('visibilitychange', run);
    return () => {
      live = false;
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', run);
    };
  }, [path, ms, on, tick]);
  return { data, error, reload: () => setTick((t) => t + 1) };
}

// ---- small drawings ---------------------------------------------------------------------------------------------

const clock = (t: number): string => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Keep a tooltip inside the chart: centred, except near either edge. */
const tipAt = (pct: number): { left: string; transform: string } => ({ left: `${pct}%`, transform: `translateX(${pct < 16 ? '0' : pct > 84 ? '-100%' : '-50%'})` });

/** A line with its area under it. Hovering shows the sample under the cursor. */
function Spark({ points, format, color = '#ffb02e', height = 70, label }: { points: { at: number; value: number }[]; format: (n: number) => string; color?: string; height?: number; label?: string }) {
  const [at, setAt] = useState<number | null>(null);
  const w = 300;
  const values = points.map((p) => p.value);
  const max = Math.max(1, ...values);
  const xOf = (i: number): number => (points.length > 1 ? (i / (points.length - 1)) * w : w / 2);
  const yOf = (v: number): number => height - 4 - (v / max) * (height - 10);
  const pts = points.length > 1 ? points.map((p, i) => `${xOf(i).toFixed(1)},${yOf(p.value).toFixed(1)}`) : [`0,${height - 4}`, `${w},${height - 4}`];
  const hit = at !== null ? points[at] : null;
  const move = (e: MouseEvent<HTMLDivElement>) => {
    if (points.length === 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setAt(Math.round(x * (points.length - 1)));
  };
  return (
    <div className="ad-chart" onMouseMove={move} onMouseLeave={() => setAt(null)}>
      <svg className="ad-spark" viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" role="img" aria-label={label}>
        <polygon points={`0,${height} ${pts.join(' ')} ${w},${height}`} fill={color} opacity="0.14" />
        <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {hit ? (
          <>
            <line x1={xOf(at!)} x2={xOf(at!)} y1="0" y2={height} stroke="rgba(255,255,255,0.35)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <circle cx={xOf(at!)} cy={yOf(hit.value)} r="3.5" fill={color} stroke="#fff" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          </>
        ) : null}
      </svg>
      {hit ? (
        <div className="ad-tip" style={tipAt((xOf(at!) / w) * 100)}>
          <b>{format(hit.value)}</b>
          <span>{clock(hit.at)}</span>
        </div>
      ) : null}
    </div>
  );
}

/** Earned and spent per day, side by side. Hovering a day shows both. */
function Bars({ days }: { days: { day: string; earned: number; spent: number; withdrawn: number }[] }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(1, ...days.flatMap((d) => [d.earned, d.spent]));
  const hit = at !== null ? days[at] : null;
  return (
    <div className="ad-chart">
      <div className="ad-bars" role="img" aria-label="Tokens earned and spent per day">
        {days.map((d, i) => (
          <div key={d.day} className={`ad-bar${i === at ? ' on' : ''}`} onMouseEnter={() => setAt(i)} onMouseLeave={() => setAt(null)}>
            <i className="e" style={{ height: `${(d.earned / max) * 100}%` }} />
            <i className="s" style={{ height: `${(d.spent / max) * 100}%` }} />
          </div>
        ))}
      </div>
      {hit ? (
        <div className="ad-tip ad-tip-bar" style={tipAt(((at! + 0.5) / days.length) * 100)}>
          <b>{hit.day}</b>
          <span>Earned {n0(hit.earned)}</span>
          <span>Spent {n0(hit.spent)}</span>
          <span>Withdrawn {n0(hit.withdrawn)}</span>
        </div>
      ) : null}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <div className={`ad-stat${tone ? ` ${tone}` : ''}`}>
      <small>{label}</small>
      <b>{value}</b>
      {sub ? <span>{sub}</span> : null}
    </div>
  );
}

// ---- asking for a reason before something that matters -----------------------------------------------------------

interface Ask {
  title: string;
  text?: string;
  confirm: string;
  danger?: boolean;
  /** Ask for a reason (shown in the box) or a number of minutes. */
  field?: { label: string; value: string; kind: 'text' | 'minutes'; required?: boolean };
  run: (value: string) => Promise<void>;
}

function Confirm({ ask, close }: { ask: Ask; close: () => void }) {
  const [value, setValue] = useState(ask.field?.value ?? '');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (busy) return;
    if (ask.field?.required && !value.trim()) return;
    setBusy(true);
    await ask.run(value.trim());
    setBusy(false);
    close();
  };
  return (
    <div className="ad-modal" role="dialog" aria-modal="true" aria-label={ask.title} onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="ad-modal-card">
        <h3>{ask.title}</h3>
        {ask.text ? <p>{ask.text}</p> : null}
        {ask.field ? (
          <label className="ad-field">
            {ask.field.label}
            {ask.field.kind === 'minutes' ? (
              <select value={value} onChange={(e) => setValue(e.target.value)} autoFocus>
                {[5, 15, 30, 60, 180, 720, 1440].map((m) => (
                  <option key={m} value={m}>
                    {m >= 60 ? `${m / 60} hour${m === 60 ? '' : 's'}` : `${m} minutes`}
                  </option>
                ))}
              </select>
            ) : (
              <input value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void go()} autoFocus />
            )}
          </label>
        ) : null}
        <div className="ad-modal-actions">
          <button type="button" className="ad-btn" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={`ad-btn ${ask.danger ? 'danger' : 'primary'}`} onClick={() => void go()} disabled={busy || (!!ask.field?.required && !value.trim())}>
            {busy ? '...' : ask.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Do something and say how it went. */
async function doAct(a: AdminAct, after: () => void): Promise<void> {
  const r = await adminAct(a);
  if (r.ok) toast.success(r.message);
  else toast.error(r.error);
  after();
}

// ---- the tabs ----------------------------------------------------------------------------------------------------

function PowerControls({ power, ask, reload }: { power: Overview['power']; ask: (a: Ask) => void; reload: () => void }) {
  const reported = power ?? { state: 'up' as const, action: null, seconds: 0 };
  const [left, setLeft] = useState(reported.seconds);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (reported.state !== 'countdown') {
      setLeft(0);
      return;
    }
    setLeft(reported.seconds);
    const id = window.setInterval(() => setLeft((n) => (n > 0 ? n - 1 : 0)), 1000);
    return () => window.clearInterval(id);
  }, [reported.state, reported.action, reported.seconds]);

  const go = async (a: AdminAct) => {
    if (busy) return;
    setBusy(true);
    await doAct(a, reload);
    setBusy(false);
  };
  const counting = reported.state === 'countdown';
  const down = reported.state === 'down';
  const verb = reported.action === 'restart' ? 'restart' : 'shut down';
  const line = !power
    ? 'This server has not reported whether it can be shut down from here.'
    : counting
      ? `The server will ${verb} in ${left} ${left === 1 ? 'second' : 'seconds'}.`
      : down
        ? 'The world is shut down. Players cannot join until it is started.'
        : 'The world is open.';

  return (
    <div className="ad-power">
      <p className="ad-note">{line}</p>
      <div className="ad-power-row">
        <button type="button" className="ad-btn primary" disabled={busy || reported.state === 'up'} onClick={() => void go({ a: 'start' })}>
          {counting ? 'Cancel countdown' : 'Start'}
        </button>
        <button
          type="button"
          className="ad-btn danger"
          disabled={busy || counting || down}
          onClick={() =>
            ask({
              title: 'Shut the server down?',
              text: 'Players see a countdown in the game. After 30 seconds the world closes and they are put out. Start opens it again.',
              confirm: 'Shut down in 30s',
              danger: true,
              run: () => go({ a: 'shutdown' }),
            })
          }
        >
          Shutdown
        </button>
        <button
          type="button"
          className="ad-btn danger"
          disabled={busy || counting}
          onClick={() =>
            ask({
              title: 'Restart the server?',
              text: 'Players see a countdown in the game. After 30 seconds everyone is put out and the world reloads. On the live server the process starts again, and this page may drop for a few seconds.',
              confirm: 'Restart in 30s',
              danger: true,
              run: () => go({ a: 'restart' }),
            })
          }
        >
          Restart
        </button>
      </div>
    </div>
  );
}

function OverviewTab({ ask }: { ask: (a: Ask) => void }) {
  const { data: o, error, reload } = usePoll<Overview>('overview', 2000);
  if (!o) return <p className="ad-empty">{error || 'Reading the server...'}</p>;
  const s = o.server;
  const w = o.world;
  const a = o.accounts;
  const eco = o.token.economy;
  const hist: Sample[] = o.history;
  const memPct = s.systemMemoryMb ? Math.round(((s.systemMemoryMb - s.systemFreeMb) / s.systemMemoryMb) * 100) : 0;
  const slow = o.room.tickMsAvg > 1000 / w.tickHz / 2;
  return (
    <div className="ad-grid">
      <section className="ad-panel wide">
        <h2>Right now</h2>
        <div className="ad-stats">
          <Stat label="Players online" value={`${w.players - w.bots}`} sub={`+ ${w.bots} bots · ${w.capacity} places`} tone="good" />
          <Stat label="Open connections" value={s.connections} sub="websockets" />
          <Stat label="Monsters in the world" value={n0(w.mobs)} sub={`${w.kind} world`} />
          <Stat label="Kicks / strikes" value={`${o.room.kicks} / ${o.room.strikes}`} sub="since the server started" />
          <Stat label="Bans" value={o.bans} sub={`${o.admins} admin wallet${o.admins === 1 ? '' : 's'}`} tone={o.bans ? 'warn' : undefined} />
        </div>
        <div className="ad-charts">
          <figure>
            <figcaption>Players online (last {Math.max(1, Math.round((hist.length * 60) / 3600))} h, bots not counted)</figcaption>
            <Spark points={hist.map((h) => ({ at: h.at, value: h.players - h.bots }))} format={(n) => `${n0(n)} players`} color="#3cf08f" label="Players online" />
          </figure>
          <figure>
            <figcaption>Tick time, ms (budget {Math.round(1000 / w.tickHz)})</figcaption>
            <Spark points={hist.map((h) => ({ at: h.at, value: h.tickMs }))} format={(n) => `${n.toFixed(1)} ms`} color={slow ? '#ff7a5c' : '#9945ff'} label="Tick time" />
          </figure>
          <figure>
            <figcaption>Server memory, MB</figcaption>
            <Spark points={hist.map((h) => ({ at: h.at, value: h.memoryMb }))} format={(n) => `${n0(n)} MB`} color="#4ab8ff" label="Memory" />
          </figure>
        </div>
      </section>

      <section className="ad-panel">
        <h2>Players and characters</h2>
        <div className="ad-stats two">
          <Stat label="Characters" value={n0(a.characters)} />
          <Stat label="Wallets" value={n0(a.wallets)} />
          <Stat label="Active, 24 h" value={n0(a.activeDay)} sub="wallets" />
          <Stat label="Active, 7 days" value={n0(a.activeWeek)} sub="wallets" />
          <Stat label="New, 24 h" value={n0(a.newDay)} sub="characters" />
          <Stat label="New, 7 days" value={n0(a.newWeek)} sub="characters" />
        </div>
        <p className="ad-note">{n0(a.sessions)} sign-ins are open right now.</p>
      </section>

      <section className="ad-panel">
        <h2>Server</h2>
        <dl className="ad-dl">
          <dt>Version</dt>
          <dd>
            {s.version} · protocol {s.protocol}
          </dd>
          <dt>Up for</dt>
          <dd>{span(s.uptimeSec)}</dd>
          <dt>Tick</dt>
          <dd className={slow ? 'bad' : ''}>
            {o.room.tickMsAvg.toFixed(1)} ms average · {o.room.tickMsMax.toFixed(0)} ms worst · {n0(o.room.overruns)} overruns
          </dd>
          <dt>Memory</dt>
          <dd>
            {s.memoryMb} MB used by the game ({s.heapMb} MB heap) · machine {memPct}% of {n0(s.systemMemoryMb)} MB
          </dd>
          <dt>Load</dt>
          <dd>
            {s.load.join(' · ')} on {s.cpus} CPU{s.cpus === 1 ? '' : 's'}
          </dd>
          <dt>Database</dt>
          <dd>{s.dbMb === null ? 'in memory' : `${s.dbMb} MB`}</dd>
          <dt>World</dt>
          <dd>
            {w.kind} · seed {w.seed} · {w.mode} · {w.tickHz} ticks/s · {w.stored ? 'saved' : 'not saved'}
            {w.cheats ? ' · CHEATS ON' : ''}
          </dd>
          <dt>Node</dt>
          <dd>{s.node}</dd>
        </dl>
        <PowerControls power={o.power} ask={ask} reload={reload} />
      </section>

      <section className="ad-panel wide">
        <h2>$SOLRIFT economy</h2>
        {!o.token.live ? <p className="ad-note">The token is not live on this server.</p> : null}
        <div className="ad-stats">
          <Stat label="Paid today" value={n0(eco.paidToday)} sub={`of a ${n0(eco.dailyPool)} pool`} />
          <Stat label="Held in balances" value={n0(eco.held.tokens)} sub={`${n0(eco.held.wallets)} wallets`} />
          <Stat label="Earners, 7 days" value={n0(eco.earners7d)} />
          <Stat label="Earned, 14 days" value={n0(eco.totals.earned.total)} sub={`${n0(eco.totals.earned.achievements)} achievements · ${n0(eco.totals.earned.clears)} clears · ${n0(eco.totals.earned.bounties)} bounties`} />
          <Stat label="Spent, 14 days" value={n0(eco.totals.spent.total)} sub={eco.returnedPct === null ? undefined : `${eco.returnedPct}% of what was earned came back`} />
          <Stat label="Withdrawn" value={n0(eco.totals.withdrawn)} sub={o.token.canWithdraw ? 'withdrawals open' : 'withdrawals closed'} tone={o.token.canWithdraw ? undefined : 'warn'} />
        </div>
        <figure className="ad-fig">
          <figcaption>
            Last 14 days: <span className="key e" /> earned <span className="key s" /> spent
          </figcaption>
          <Bars days={eco.days} />
        </figure>
      </section>
    </div>
  );
}

function PlayersTab({ ask }: { ask: (a: Ask) => void }) {
  const { data, error, reload } = usePoll<{ players: AdminPlayer[] }>('players', 4000);
  const [q, setQ] = useState('');
  const [showBots, setShowBots] = useState(true);
  const rows = useMemo(() => {
    const all = data?.players ?? [];
    const f = q.trim().toLowerCase();
    return all.filter((p) => (showBots || !p.bot) && (!f || p.name.toLowerCase().includes(f) || (p.wallet ?? '').toLowerCase().includes(f) || (p.ip ?? '').includes(f))).sort((a, b) => Number(a.bot) - Number(b.bot) || a.name.localeCompare(b.name));
  }, [data, q, showBots]);
  if (!data) return <p className="ad-empty">{error || 'Looking around...'}</p>;
  const real = data.players.filter((p) => !p.bot).length;
  return (
    <section className="ad-panel wide">
      <div className="ad-bar-row">
        <h2>
          In the game now <span className="ad-count">{real} players</span>
          <span className="ad-count dim">{data.players.length - real} bots</span>
        </h2>
        <div className="ad-tools">
          <input className="ad-input" placeholder="Search name, wallet or address" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="ad-check">
            <input type="checkbox" checked={showBots} onChange={(e) => setShowBots(e.target.checked)} /> show bots
          </label>
        </div>
      </div>
      {rows.length === 0 ? <p className="ad-empty">Nobody matches.</p> : null}
      <div className="ad-table-wrap">
        <table className="ad-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Class</th>
              <th>Wallet</th>
              <th>Where</th>
              <th>Address</th>
              <th>Strikes</th>
              <th className="r">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className={p.bot ? 'bot' : ''}>
                <td>
                  <b>{p.name}</b>
                  {p.bot ? <em className="tag">bot</em> : null}
                  {p.guest && !p.bot ? <em className="tag">guest</em> : null}
                  {p.admin ? <em className="tag admin">admin</em> : null}
                  {p.mutedSeconds > 0 ? <em className="tag warn">muted {Math.ceil(p.mutedSeconds / 60)}m</em> : null}
                </td>
                <td>{p.cls ? `${p.cls} ${p.level}` : '-'}</td>
                <td title={p.wallet ?? ''}>{short(p.wallet) || '-'}</td>
                <td className="mono">
                  {p.x}, {p.y}, {p.z}
                </td>
                <td className="mono">{p.ip ?? '-'}</td>
                <td className={p.strikes > 10 ? 'bad' : ''}>{p.strikes || 0}</td>
                <td className="r">
                  {p.admin ? (
                    <span className="ad-dim">protected</span>
                  ) : (
                    <span className="ad-actions">
                      {p.mutedSeconds > 0 ? (
                        <button className="ad-btn small" onClick={() => void doAct({ a: 'unmute', id: p.id }, reload)}>
                          Unmute
                        </button>
                      ) : !p.bot ? (
                        <button
                          className="ad-btn small"
                          onClick={() =>
                            ask({ title: `Mute ${p.name}`, text: 'They stay in the game but cannot speak in public chat.', confirm: 'Mute', field: { label: 'For', value: '30', kind: 'minutes' }, run: (v) => doAct({ a: 'mute', id: p.id, minutes: Number(v) || 30 }, reload) })
                          }
                        >
                          Mute
                        </button>
                      ) : null}
                      <button
                        className="ad-btn small"
                        onClick={() => ask({ title: `Kick ${p.name}`, text: 'They are put out of the game and can come back.', confirm: 'Kick', field: { label: 'Reason (optional)', value: '', kind: 'text' }, run: (v) => doAct({ a: 'kick', id: p.id, reason: v }, reload) })}
                      >
                        Kick
                      </button>
                      {!p.bot && !p.guest ? (
                        <button
                          className="ad-btn small danger"
                          onClick={() =>
                            ask({ title: `Ban ${p.name}`, text: 'Every character of this wallet is put out and cannot get back in until you lift the ban.', confirm: 'Ban the wallet', danger: true, field: { label: 'Reason', value: '', kind: 'text', required: true }, run: (v) => doAct({ a: 'ban', id: p.id, reason: v }, reload) })
                          }
                        >
                          Ban
                        </button>
                      ) : null}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function AccountsTab({ ask }: { ask: (a: Ask) => void }) {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const id = window.setTimeout(() => setTerm(q), 300);
    return () => window.clearTimeout(id);
  }, [q]);
  const { data, error, reload } = usePoll<{ accounts: AdminAccount[] }>(`accounts?q=${encodeURIComponent(term)}`, 15000);
  return (
    <section className="ad-panel wide">
      <div className="ad-bar-row">
        <h2>Characters</h2>
        <div className="ad-tools">
          <input className="ad-input" placeholder="Search a name, a wallet address or a character id" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
      </div>
      {!data ? <p className="ad-empty">{error || 'Searching...'}</p> : null}
      {data && data.accounts.length === 0 ? <p className="ad-empty">No character matches.</p> : null}
      {data && data.accounts.length > 0 ? (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Class</th>
                <th>Wallet</th>
                <th>Made</th>
                <th>Last seen</th>
                <th>Status</th>
                <th className="r">Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.accounts.map((a) => (
                <tr key={a.id}>
                  <td>
                    <b>{a.name}</b>
                    {!a.hasCharacter ? <em className="tag">empty</em> : null}
                    {a.admin ? <em className="tag admin">admin</em> : null}
                  </td>
                  <td>{a.class ? `${a.class} ${a.level || ''}` : '-'}</td>
                  <td title={a.wallet}>{short(a.wallet)}</td>
                  <td>{when(a.createdAt)}</td>
                  <td title={when(a.lastLoginAt)}>{ago(a.lastLoginAt)}</td>
                  <td>
                    {a.banned ? <em className="tag bad">banned: {a.banned.reason || 'no reason'}</em> : a.inGame ? <em className="tag good">in game</em> : <span className="ad-dim">offline</span>}
                  </td>
                  <td className="r">
                    <span className="ad-actions">
                      {a.hasCharacter ? (
                        <button
                          type="button"
                          className="ad-btn small danger"
                          onClick={() =>
                            ask({
                              title: `Delete ${a.name}?`,
                              text: a.inGame ? 'They are in the game and will be put out. The character and its progress are removed. This cannot be undone.' : 'The character and its progress are removed. This cannot be undone.',
                              confirm: 'Delete character',
                              danger: true,
                              run: () => doAct({ a: 'delete-character', account: a.id }, reload),
                            })
                          }
                        >
                          Delete
                        </button>
                      ) : null}
                      {a.admin ? (
                        <span className="ad-dim">protected</span>
                      ) : a.banned ? (
                        <button type="button" className="ad-btn small" onClick={() => void doAct({ a: 'unban', key: a.wallet }, reload)}>
                          Unban
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="ad-btn small danger"
                          onClick={() => ask({ title: `Ban ${a.name}`, text: 'The wallet is banned: none of its characters can get in.', confirm: 'Ban the wallet', danger: true, field: { label: 'Reason', value: '', kind: 'text', required: true }, run: (v) => doAct({ a: 'ban', account: a.id, reason: v }, reload) })}
                        >
                          Ban
                        </button>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="ad-note">Shows the 30 seen most recently. Search to find the rest.</p>
    </section>
  );
}

function BansTab() {
  const { data, error, reload } = usePoll<{ bans: AdminBan[] }>('bans', 10000);
  if (!data) return <p className="ad-empty">{error || 'Reading the list...'}</p>;
  return (
    <section className="ad-panel wide">
      <h2>
        Banned wallets <span className="ad-count">{data.bans.length}</span>
      </h2>
      {data.bans.length === 0 ? <p className="ad-empty">Nobody is banned.</p> : null}
      {data.bans.length > 0 ? (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Wallet or character</th>
                <th>Reason</th>
                <th>By</th>
                <th>When</th>
                <th className="r" />
              </tr>
            </thead>
            <tbody>
              {data.bans.map((b) => (
                <tr key={b.key}>
                  <td>
                    <b>{b.name}</b>
                  </td>
                  <td title={b.key}>{short(b.key)}</td>
                  <td>{b.reason || '-'}</td>
                  <td className="ad-dim">{b.by}</td>
                  <td>{when(b.at)}</td>
                  <td className="r">
                    <button className="ad-btn small" onClick={() => void doAct({ a: 'unban', key: b.key }, reload)}>
                      Unban
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

function ChatTab() {
  const [lines, setLines] = useState<WebChatLine[]>([]);
  const [off, setOff] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const since = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    let live = true;
    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      const r = await adminGet<{ lines: WebChatLine[]; head: number }>(`chat?since=${since.current}`);
      if (!live) return;
      if (!r.ok) return setOff(r.error);
      setOff('');
      if (r.body.head < since.current) {
        since.current = 0;
        setLines([]);
        return;
      }
      since.current = r.body.head;
      if (r.body.lines.length) setLines((old) => [...old, ...r.body.lines].slice(-300));
    };
    void poll();
    const id = window.setInterval(() => void poll(), 2500);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);
  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    await doAct({ a: 'announce', text: t }, () => undefined);
    setSending(false);
    setText('');
  };
  return (
    <section className="ad-panel wide">
      <h2>Public chat, live</h2>
      {off ? <p className="ad-note bad">{off}</p> : null}
      <ul className="ad-chat" ref={list}>
        {lines.length === 0 ? <li className="ad-dim">Nothing said yet.</li> : null}
        {lines.map((l, i) => (
          <li key={`${l.n}-${i}`} className={l.from ? '' : 'sys'}>
            <time>{new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</time>
            {l.from ? <b>{l.from}</b> : null}
            <span>{l.text}</span>
          </li>
        ))}
      </ul>
      <div className="ad-announce">
        <input className="ad-input" placeholder="Announce to everyone in the game (shows as [Admin])" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void send()} />
        <button className="ad-btn primary" disabled={!text.trim() || sending} onClick={() => void send()}>
          Announce
        </button>
      </div>
    </section>
  );
}

function LogTab() {
  const [lines, setLines] = useState<ServerLogLine[]>([]);
  const [now, setNow] = useState<ServerNow | null>(null);
  const [off, setOff] = useState('');
  const [show, setShow] = useState<'all' | 'leave' | 'warn'>('all');
  const since = useRef(0);
  const list = useRef<HTMLUListElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    let live = true;
    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      const r = await adminGet<{ lines: ServerLogLine[]; head: number; now: ServerNow }>(`log?since=${since.current}`);
      if (!live) return;
      if (!r.ok) return setOff(r.error);
      setOff('');
      setNow(r.body.now);
      if (r.body.head < since.current) {
        since.current = 0;
        setLines([]);
        return;
      }
      since.current = r.body.head;
      if (r.body.lines.length) setLines((old) => [...old, ...r.body.lines].slice(-400));
    };
    void poll();
    const id = window.setInterval(() => void poll(), 2000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);
  useEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines, show]);
  const shown = lines.filter((l) => (show === 'all' ? true : show === 'leave' ? l.kind === 'leave' : l.level === 'warn'));
  const kindLabel = (k: ServerLogLine['kind']): string => (k === 'leave' ? 'left' : k === 'status' ? 'server' : k);
  const tickTone = now && now.tickMsMax >= 1000 ? 'bad' : now && now.tickMsMax >= 200 ? 'warn' : undefined;
  return (
    <section className="ad-panel wide">
      <h2>
        Server log, live <span className="ad-count">{shown.length}</span>
      </h2>
      {off ? <p className="ad-note bad">{off}</p> : null}
      {now ? (
        <div className="ad-stats">
          <Stat label="In the world" value={now.players} sub={`${now.players - now.bots} real, ${now.bots} bots`} />
          <Stat label="Connections" value={now.connections} />
          <Stat label="Tick" value={`${Math.round(now.tickMsAvg)} ms`} sub={`worst ${now.tickMsMax >= 1000 ? (now.tickMsMax / 1000).toFixed(1) + ' s' : now.tickMsMax + ' ms'}`} tone={tickTone} />
          <Stat label="Slow ticks" value={n0(now.overruns)} sub="over the 50 ms budget" tone={now.overruns > 0 ? 'warn' : undefined} />
          <Stat label="Memory" value={`${now.memoryMb} MB`} sub={`${n0(now.freeMb)} MB free on the machine`} tone={now.memoryMb >= 450 ? 'bad' : now.memoryMb >= 320 ? 'warn' : undefined} />
          <Stat label="Up" value={span(now.uptimeSec)} />
        </div>
      ) : null}
      <div className="ad-log-tools">
        {(
          [
            ['all', 'All'],
            ['leave', 'Disconnects'],
            ['warn', 'Warnings'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" className={`ad-btn small${show === id ? ' on' : ''}`} onClick={() => setShow(id)}>
            {label}
          </button>
        ))}
      </div>
      <ul
        className="ad-chat"
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        }}
      >
        {shown.length === 0 ? <li className="ad-dim">Nothing yet. Joins, disconnects and slow ticks show up here.</li> : null}
        {shown.map((l) => (
          <li key={l.n} className={l.level === 'warn' ? 'warn' : ''}>
            <time>{new Date(l.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time>
            <b className="kind">{kindLabel(l.kind)}</b>
            <span>{l.text}</span>
          </li>
        ))}
      </ul>
      <p className="ad-note">The last 500 events, from this run of the server. A disconnect says why: the player left, the ping went unanswered, or the connection fell too far behind.</p>
    </section>
  );
}

function AuditTab() {
  const { data, error } = usePoll<{ entries: AuditEntry[] }>('audit', 10000);
  if (!data) return <p className="ad-empty">{error || 'Reading the log...'}</p>;
  return (
    <section className="ad-panel wide">
      <h2>
        What the admins did <span className="ad-count">{data.entries.length}</span>
      </h2>
      {data.entries.length === 0 ? <p className="ad-empty">Nothing yet.</p> : null}
      {data.entries.length > 0 ? (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e, i) => (
                <tr key={`${e.at}-${i}`}>
                  <td>{when(e.at)}</td>
                  <td className="mono">{e.by}</td>
                  <td>
                    <em className={`tag${e.action === 'ban' ? ' bad' : ''}`}>{e.action}</em>
                  </td>
                  <td>{e.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="ad-note">The last 300 acts. The server's own log has every try, refused ones too.</p>
    </section>
  );
}

// ---- the page ------------------------------------------------------------------------------------------------------

/** `/admin`: the dashboard. Anyone who is not signed in with an admin wallet is sent back to the site; the page draws nothing for them. */
export function AdminPage() {
  const { status: authStatus, account, init, logout } = useAuth();
  useEffect(() => init(), [init]);
  const signed = authStatus === 'in' && !!account;
  // Known already, from the session: a signed-out visitor, or a wallet the server says is not an admin.
  const turnedAway = authStatus === 'out' || account?.admin === false;
  const me = usePoll<{ admin: boolean; name: string; wallet: string }>('me', 60_000, signed && !turnedAway);
  const [tab, setTab] = useState<Tab>('overview');
  const [asking, setAsking] = useState<Ask | null>(null);
  const ask = useCallback((a: Ask) => setAsking(a), []);
  const { data: head } = usePoll<Overview>('overview', 10_000, signed && !!me.data);

  useEffect(() => {
    const h = decodeURIComponent(location.hash.replace('#', '')) as Tab;
    if (TABS.some((t) => t.id === h)) setTab(h);
  }, []);
  const pick = (t: Tab) => {
    setTab(t);
    history.replaceState(null, '', `#${t}`);
  };
  const denied = me.error !== '' && /not an admin|sign in first/i.test(me.error);
  useEffect(() => {
    if (authStatus === 'loading') return;
    if (turnedAway || denied) location.replace('/');
  }, [authStatus, turnedAway, denied]);

  // Nothing is drawn until the server has confirmed this wallet. Anyone else is already on the way back to the site.
  if (!me.data) {
    if (me.error && !denied) {
      return (
        <div className="ad" id="admin-root">
          <main className="ad-main">
            <p className="ad-empty">{me.error}</p>
          </main>
        </div>
      );
    }
    return null;
  }

  const body = (
    <>
      <nav className="ad-tabs" aria-label="Dashboard sections">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => pick(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>
      {tab === 'overview' && <OverviewTab ask={ask} />}
      {tab === 'players' && <PlayersTab ask={ask} />}
      {tab === 'accounts' && <AccountsTab ask={ask} />}
      {tab === 'bans' && <BansTab />}
      {tab === 'chat' && <ChatTab />}
      {tab === 'log' && <LogTab />}
      {tab === 'audit' && <AuditTab />}
    </>
  );

  return (
    <div className="ad" id="admin-root">
      <header className="ad-head">
        <div className="ad-title">
          <h1>SolRift admin</h1>
          {head ? (
            <span className="ad-pill" title={`${head.world.bots} of them are bots`}>
              <i /> {head.world.players - head.world.bots} online
            </span>
          ) : null}
        </div>
        <div className="ad-who">
          {me.data ? (
            <span>
              {me.data.name} <small>{short(me.data.wallet)}</small>
            </span>
          ) : null}
          <a className="ad-btn small" href="/">
            Back to the site
          </a>
          {signed ? (
            <button type="button" className="ad-btn small" onClick={() => void logout()}>
              Sign out
            </button>
          ) : null}
        </div>
      </header>
      <main className="ad-main">{body}</main>
      {asking ? <Confirm ask={asking} close={() => setAsking(null)} /> : null}
    </div>
  );
}
