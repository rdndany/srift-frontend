import type { WebChatLine } from '@solrift/shared';
import type { TokenEconomy } from '../token/store';

/** The admin dashboard's link to the server (`/api/admin/*`, see apps/server/src/adminApi.ts). The server decides who may use it; this only asks. */

export interface AdminPlayer {
  id: number;
  name: string;
  bot: boolean;
  guest: boolean;
  admin: boolean;
  account: string | null;
  wallet: string | null;
  cls: string | null;
  level: number;
  x: number;
  y: number;
  z: number;
  mutedSeconds: number;
  ip: string | null;
  strikes: number;
}

export interface AdminAccount {
  id: string;
  name: string;
  wallet: string;
  class: string | null;
  level: number;
  hasCharacter: boolean;
  createdAt: number;
  lastLoginAt: number;
  inGame: boolean;
  banned: { reason: string; by: string; at: number } | null;
  admin: boolean;
}

export interface AdminBan {
  key: string;
  name: string;
  by: string;
  reason: string;
  at: number;
}

export interface AuditEntry {
  at: number;
  by: string;
  action: string;
  detail: string;
}

export interface Sample {
  at: number;
  players: number;
  bots: number;
  tickMs: number;
  memoryMb: number;
}

export type LogLevel = 'info' | 'warn';
export type LogKind = 'status' | 'join' | 'leave' | 'stall' | 'note';

export interface ServerLogLine {
  n: number;
  at: number;
  level: LogLevel;
  kind: LogKind;
  text: string;
}

/** The room, right now, sent with each page of the live log. */
export interface ServerNow {
  at: number;
  players: number;
  bots: number;
  connections: number;
  tickMsAvg: number;
  tickMsMax: number;
  overruns: number;
  memoryMb: number;
  freeMb: number;
  uptimeSec: number;
}

export interface Overview {
  server: {
    version: string;
    protocol: number;
    node: string;
    startedAt: number;
    uptimeSec: number;
    connections: number;
    memoryMb: number;
    heapMb: number;
    systemMemoryMb: number;
    systemFreeMb: number;
    load: number[];
    cpus: number;
    dbMb: number | null;
  };
  room: { players: number; ticks: number; tickMsAvg: number; tickMsMax: number; overruns: number; strikes: number; kicks: number };
  world: { kind: string; seed: number; tickHz: number; tick: number; capacity: number; players: number; bots: number; mobs: number; mode: string; cheats: boolean; stored: boolean };
  accounts: { characters: number; wallets: number; newDay: number; newWeek: number; activeDay: number; activeWeek: number; sessions: number };
  token: { live: boolean; canWithdraw: boolean; economy: TokenEconomy };
  bans: number;
  admins: number;
  history: Sample[];
  /** Absent on a server that has not been updated yet. */
  power?: { state: 'up' | 'down' | 'countdown'; action: 'shutdown' | 'restart' | null; seconds: number };
}

export type AdminAct =
  | { a: 'kick'; id: number; reason?: string }
  | { a: 'mute'; id: number; minutes: number }
  | { a: 'unmute'; id: number }
  | { a: 'ban'; id?: number; account?: string; reason?: string }
  | { a: 'unban'; key: string }
  | { a: 'announce'; text: string }
  | { a: 'shutdown' }
  | { a: 'restart' }
  | { a: 'start' }
  | { a: 'delete-character'; account: string };

export type Reply<T> = { ok: true; status: number; body: T } | { ok: false; status: number; error: string };

export async function adminGet<T>(path: string): Promise<Reply<T>> {
  try {
    const res = await fetch(`/api/admin/${path}`, { credentials: 'same-origin', cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: (body as { error?: string }).error ?? `The server answered ${res.status}.` };
    return { ok: true, status: res.status, body: body as T };
  } catch {
    return { ok: false, status: 0, error: 'The game server cannot be reached.' };
  }
}

export async function adminAct(a: AdminAct): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/admin/act', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify(a) });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
    if (res.ok && body.ok) return { ok: true, message: body.message ?? 'Done.' };
    return { ok: false, error: body.error ?? `The server answered ${res.status}.` };
  } catch {
    return { ok: false, error: 'The game server cannot be reached.' };
  }
}

export type { WebChatLine };
