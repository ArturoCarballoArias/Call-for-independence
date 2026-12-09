import type { Division, Tier } from './types';

export const TIERS: { tier: Tier; min: number; quality: number; wage: number }[] = [
  { tier: 'Green', min: 0, quality: 0.7, wage: 1.0 },
  { tier: 'Trained', min: 100, quality: 0.85, wage: 1.1 },
  { tier: 'Regular', min: 250, quality: 1.0, wage: 1.25 },
  { tier: 'Veteran', min: 450, quality: 1.2, wage: 1.5 },
  { tier: 'Elite', min: 700, quality: 1.45, wage: 2.0 },
];

export const MAX_XP = 1000;

function tierInfo(xp: number) {
  let t = TIERS[0];
  for (const info of TIERS) if (xp >= info.min) t = info;
  return t;
}

export function tierOf(xp: number): Tier {
  return tierInfo(xp).tier;
}

/** Combat quality multiplier; interpolated slightly inside a tier so every point of XP matters. */
export function qualityOf(xp: number): number {
  const i = TIERS.indexOf(tierInfo(xp));
  const cur = TIERS[i];
  const nxt = TIERS[i + 1];
  if (!nxt) return cur.quality + ((xp - cur.min) / (MAX_XP - cur.min)) * 0.1;
  const f = (xp - cur.min) / (nxt.min - cur.min);
  return cur.quality + f * (nxt.quality - cur.quality) * 0.5;
}

export function wageMultiplier(xp: number): number {
  return tierInfo(xp).wage;
}

/** XP after mixing `added` soldiers of `addedXp` into a division (recruits or reinforcements). */
export function blendXp(soldiers: number, xp: number, added: number, addedXp: number): number {
  const total = soldiers + added;
  if (total <= 0) return xp;
  return (soldiers * xp + added * addedXp) / total;
}

/** XP of fresh recruits: raw levies, but they pick something up from the men around them. */
export const RECRUIT_XP = 0;

/** Add soldiers into a division, diluting its experience. */
export function addSoldiers(div: Division, added: number, addedXp = RECRUIT_XP): void {
  if (added <= 0) return;
  div.xp = blendXp(div.soldiers, div.xp, added, addedXp);
  div.soldiers += added;
}

export function gainXp(div: Division, amount: number): void {
  div.xp = Math.max(0, Math.min(MAX_XP, div.xp + amount));
}

/** Fighting power as a commander would judge it: numbers, training and spirit. */
export function powerOf(ds: Division[]): number {
  return ds.reduce((a, d) => a + d.soldiers * qualityOf(d.xp) * (0.45 + d.morale / 180), 0);
}
