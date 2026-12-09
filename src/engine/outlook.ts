import { B } from './balance';
import { upkeep } from './economy';
import { MAX_XP, qualityOf, TIERS, tierOf } from './experience';
import type { Division, GameState, Tier } from './types';
import { hasPerk, isExposed } from './util';

/** How many wounded return to the ranks and how many die at the end of this week. Used by recover(). */
export function weeklyWounds(g: GameState, d: Division): { recover: number; die: number } {
  const care = d.side === 'rebel' && hasPerk(g, 'surgeons');
  const die = Math.round(d.wounded * B.woundedDie * (care ? 0.5 : 1));
  // At least one man a week gets back on his feet: small numbers must not round down to nobody.
  const rate = Math.round(d.wounded * (B.woundedRecover + (care ? 0.15 : 0)));
  const recover = Math.min(d.wounded - die, d.wounded > 0 ? Math.max(1, rate) : 0);
  return { recover, die };
}

/** Wounded the Rest action returns to the ranks at once: a share of them, and always at least one. */
export function restHeals(d: Division): number {
  return d.wounded > 0 ? Math.min(d.wounded, Math.max(1, Math.round(d.wounded * B.restHeal))) : 0;
}

/** Morale a division regains in a week, and the most it can reach by resting. */
export function moraleRecovery(d: Division): { gain: number; cap: number } {
  const resting = d.task.type === 'home' || d.kind === 'rebelGarrison';
  return { gain: resting ? 7 : 3, cap: resting ? 85 : 75 };
}

export interface DivisionOutlook {
  tier: Tier;
  quality: number;
  /** XP still needed for the next tier (null at Elite). */
  nextTier: Tier | null;
  xpToNext: number | null;
  /** Share of the way through the current tier, 0..1. */
  tierProgress: number;
  woundedRecover: number;
  woundedDie: number;
  /** Wounded the Rest action would return to the ranks right now. */
  restHeals: number;
  wagesPerWeek: number;
  morale: { gain: number; cap: number };
  exposed: boolean;
}

/** Everything the division screen shows about a unit's near future. */
export function divisionOutlook(g: GameState, d: Division): DivisionOutlook {
  const tier = tierOf(d.xp);
  const i = TIERS.findIndex((t) => t.tier === tier);
  const next = TIERS[i + 1];
  const top = next ? next.min : MAX_XP;
  const w = weeklyWounds(g, d);
  const qm = d.side === 'rebel' && hasPerk(g, 'quartermaster') ? 0.85 : 1;
  return {
    tier,
    quality: qualityOf(d.xp),
    nextTier: next?.tier ?? null,
    xpToNext: next ? Math.max(0, Math.ceil(next.min - d.xp)) : null,
    tierProgress: Math.min(1, (d.xp - TIERS[i].min) / Math.max(1, top - TIERS[i].min)),
    woundedRecover: w.recover,
    woundedDie: w.die,
    restHeals: restHeals(d),
    wagesPerWeek: upkeep(d) * qm,
    morale: moraleRecovery(d),
    exposed: d.kind === 'rebelBand' && isExposed(d),
  };
}
