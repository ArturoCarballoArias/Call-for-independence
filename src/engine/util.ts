import { getGeometry } from './world/geometry';
import type { Division, GameState, LogEntry, Place, Province } from './types';
import { B } from './balance';
import { Rng } from './rng';

export const rngOf = (g: GameState) => new Rng(g);

export function neighborsOf(id: number): number[] {
  return getGeometry().provinces[id].neighbors;
}

export function isAdjacent(a: number, b: number): boolean {
  return neighborsOf(a).includes(b);
}

/** Shortest path (list of province ids, excluding start). */
export function path(from: number, to: number): number[] {
  if (from === to) return [];
  const prev = new Map<number, number>([[from, -1]]);
  const q = [from];
  while (q.length) {
    const c = q.shift()!;
    if (c === to) break;
    for (const n of neighborsOf(c)) if (!prev.has(n)) {
      prev.set(n, c);
      q.push(n);
    }
  }
  if (!prev.has(to)) return [];
  const out: number[] = [];
  for (let c = to; c !== from; c = prev.get(c)!) out.unshift(c);
  return out;
}

export function distance(from: number, to: number): number {
  return from === to ? 0 : path(from, to).length || Infinity;
}

export function province(g: GameState, id: number): Province {
  return g.provinces[id];
}

export function divisionsIn(g: GameState, provinceId: number, side?: 'crown' | 'rebel'): Division[] {
  return g.divisions.filter((d) => d.provinceId === provinceId && (!side || d.side === side) && d.soldiers + d.wounded > 0);
}

/** Divisions in one place of a province: its outskirts or inside its settlement. */
export function divisionsAt(g: GameState, provinceId: number, location: Place, side?: 'crown' | 'rebel'): Division[] {
  return divisionsIn(g, provinceId, side).filter((d) => d.location === location);
}

/** A band whose exposure has reached the threshold: the Crown knows where it is. */
export function isExposed(d: Division): boolean {
  return (d.exposure ?? 0) >= B.exposeThreshold;
}

export function addExposure(d: Division, amount: number): void {
  d.exposure = clamp((d.exposure ?? 0) + amount, 0, 100);
}

/** The leader's band. */
export function band(g: GameState): Division | undefined {
  return g.divisions.find((d) => d.id === g.rebellion.bandId);
}

/** The band currently taking orders (falls back to the leader's band). */
export function activeBand(g: GameState): Division | undefined {
  return g.divisions.find((d) => d.id === g.rebellion.activeBandId && d.kind === 'rebelBand') ?? band(g);
}

/** All mobile rebel bands, the leader's first. */
export function rebelBands(g: GameState): Division[] {
  return g.divisions.filter((d) => d.kind === 'rebelBand').sort((a, b) => (a.id === g.rebellion.bandId ? -1 : b.id === g.rebellion.bandId ? 1 : a.id - b.id));
}

export function hasPerk(g: GameState, id: string): boolean {
  return g.rebellion.perks.includes(id);
}

export function totalPop(p: Province): number {
  return p.ruralPop + p.settlement.pop;
}

export function log(g: GameState, text: string, kind: LogEntry['kind'] = 'info', battleId?: number): void {
  g.log.push({ turn: g.turn, text, kind, battleId });
  if (g.log.length > 300) g.log.splice(0, g.log.length - 300);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function addAlert(g: GameState, amount: number): void {
  const quiet = 1 - 0.08 * (g.upgrades.quiet ?? 0);
  g.kingdom.alert = clamp(g.kingdom.alert + amount * quiet, 0, 100);
}

/** Remove a number of people from a province's population (rural first or settlement first). */
export function takePop(p: Province, n: number, preferSettlement = false): number {
  let left = Math.max(0, Math.floor(n));
  const takeFrom = (key: 'rural' | 'settlement') => {
    const have = key === 'rural' ? p.ruralPop : p.settlement.pop;
    const t = Math.min(have, left);
    if (key === 'rural') p.ruralPop -= t;
    else p.settlement.pop -= t;
    left -= t;
  };
  if (preferSettlement) {
    takeFrom('settlement');
    takeFrom('rural');
  } else {
    takeFrom('rural');
    takeFrom('settlement');
  }
  return Math.floor(n) - left;
}

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** "the X" unless the name already starts with "The" (e.g. "The Royal Guard"). */
/** The building a settlement's defenders fall back into, and how hard it is to storm (walls 1–3). */
export function strongholdOf(p: Province): { name: string; walls: number } {
  const name = { capital: 'citadel', city: 'castle', town: 'armoury', village: 'old church' }[p.settlement.kind];
  return { name, walls: Math.min(3, Math.max(1, p.settlement.walls + 1)) };
}

export function the(name: string): string {
  return /^the /i.test(name) ? name : `the ${name}`;
}

/** Same, capitalised for the start of a sentence. */
export function The(name: string): string {
  const t = the(name);
  return t[0].toUpperCase() + t.slice(1);
}
