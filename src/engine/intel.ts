import { findChance, trackChance } from './ai';
import type { Division, GameState } from './types';
import { distance, hasPerk, neighborsOf } from './util';

/**
 * How much the rebels learn about the hunters (0–3): the Scouts perk and the Ears Everywhere legacy upgrade each add to it.
 * 0: you only know about armies already searching your province.
 * 1: also armies marching on it, and when they arrive.
 * 2: also how likely a search is to find you, staying put or lying low.
 * 3: also how likely they are to follow your trail if you march away.
 */
export function intelLevel(g: GameState): number {
  return Math.min(3, (hasPerk(g, 'scouts') ? 1 : 0) + (g.upgrades.informers ?? 0));
}

export interface HuntThreat {
  level: number;
  /** Crown armies in the band's province that will search it at the end of this week. */
  searching: Division[];
  /** Level 1+: armies marching on the band's province, with weeks until they arrive (they search the week after). */
  coming: { d: Division; eta: number }[];
  /** Level 2+: chance a search finds the band if it stays as it is, and if it lies low. */
  find?: { stay: number; low: number };
  /** Level 3+: chance searchers who miss the band follow it into a neighbouring province (lowest and highest). */
  trail?: { min: number; max: number };
}

/** The hunters closing in on a band, as far as its friends can tell. Never changes the game. */
export function huntThreat(g: GameState, b: Division): HuntThreat {
  const level = intelLevel(g);
  const hunting = (d: Division) =>
    d.side === 'crown' && d.soldiers > 0 && (d.task.type === 'hunt' || d.task.type === 'retake') && d.task.targetProvinceId === b.provinceId;
  const searching = g.divisions.filter((d) => hunting(d) && d.provinceId === b.provinceId);
  const coming =
    level >= 1
      ? g.divisions
          .filter((d) => hunting(d) && d.provinceId !== b.provinceId)
          .map((d) => ({ d, eta: distance(d.provinceId, b.provinceId) }))
          .sort((x, y) => x.eta - y.eta)
      : [];
  const t: HuntThreat = { level, searching, coming };
  if (level >= 2 && (searching.length || coming.length)) {
    const wanted = [...searching, ...coming.map((c) => c.d)].some((d) => d.task.type === 'hunt' && d.task.bandId === b.id);
    const stay = findChance(g, b, wanted);
    const low = findChance(g, { ...b, stance: 'hidden' }, wanted);
    t.find = { stay: Math.min(1, stay), low: Math.min(1, low) };
  }
  if (level >= 3 && searching.length) {
    const odds = neighborsOf(b.provinceId).map((n) => trackChance(g, b, g.provinces[n]));
    t.trail = { min: Math.min(...odds), max: Math.max(...odds) };
  }
  return t;
}
