import { B } from './balance';
import { addSoldiers, blendXp } from './experience';
import type { Division, GameState, Province } from './types';
import { takePop, totalPop } from './util';

/** How many people a rebel recruiter could raise in a province right now. */
export function rebelRecruitable(g: GameState, p: Province): number {
  const silver = 1 + 0.15 * (g.upgrades.recruiter ?? 0);
  const level = 1 + 0.05 * renownLevel(g.rebellion.renown);
  const ownBonus = p.controller === 'rebel' ? 1.5 : 1;
  // Willingness grows faster than linearly with sympathy: a few malcontents rarely act, a roused province does.
  return Math.max(0, Math.floor(totalPop(p) * Math.pow(p.sympathy / 100, 1.5) * B.rebelRecruitRate * (1 - p.rebelFatigue) * silver * level * ownBonus));
}

export function rebelRecruitCost(g: GameState): number {
  return B.rebelRecruitCost * (1 - 0.1 * (g.upgrades.recruiter ?? 0));
}

export function renownLevel(renown: number): number {
  return Math.floor(Math.sqrt(Math.max(0, renown) / 40));
}

/** Rebel recruiting turns out between these shares of the expected number. */
export const RECRUIT_ROLL = { min: 0.6, max: 1.2 } as const;

/**
 * Recruit from the local population into a rebel division. Returns the number raised.
 * `roll` scales how many answer the call (see RECRUIT_ROLL); `maxCount` is the most the player asked for.
 */
export function recruitRebels(g: GameState, div: Division, p: Province, maxCount = Infinity, roll = 1): number {
  const cost = rebelRecruitCost(g);
  const affordable = Math.floor(g.rebellion.coin / cost);
  const n = Math.min(Math.floor(rebelRecruitable(g, p) * roll), affordable, maxCount);
  if (n <= 0) return 0;
  // A band inside the walls recruits from the townsfolk first.
  const taken = takePop(p, n, div.location === 'settlement');
  addSoldiers(div, taken);
  g.rebellion.coin -= taken * cost;
  p.rebelFatigue = Math.min(0.95, p.rebelFatigue + B.fatiguePerRecruit);
  g.rebellion.stats.recruited += taken;
  return taken;
}

/** Crown levies: governors and the king refill divisions at their home province. */
export function crownRecruit(g: GameState, div: Division, treasury: { value: number }): number {
  const deficit = div.targetStrength - div.soldiers - div.wounded;
  if (deficit <= 0) return 0;
  const p = g.provinces[div.homeProvinceId];
  if (p.controller !== 'crown') return 0;
  const loyalty = (100 - p.sympathy) / 100;
  const available = Math.floor(totalPop(p) * loyalty * B.crownRecruitRate * (1 - p.crownFatigue));
  const affordable = Math.floor(Math.max(0, treasury.value - 300) / B.crownRecruitCost);
  // Elite units train their men before they join, so they recruit slowly but keep their edge.
  const elite = div.kind === 'royalGuard' || div.kind === 'royalElite';
  const n = Math.min(deficit, available, affordable, elite ? Math.ceil(div.targetStrength * 0.04) : Infinity);
  if (n <= 0) return 0;
  const taken = takePop(p, n, true);
  addSoldiers(div, taken, elite ? 250 : 0);
  treasury.value -= taken * B.crownRecruitCost * (elite ? 2 : 1);
  p.crownFatigue = Math.min(0.9, p.crownFatigue + 0.08);
  return taken;
}

/** Move soldiers from one division to another. The receiver's experience is blended with the donor's. */
export function transferSoldiers(from: Division, to: Division, count: number): number {
  const n = Math.max(0, Math.min(Math.floor(count), from.soldiers));
  if (n === 0) return 0;
  // A reinforcement draft is never quite as cohesive: the newcomers count a little below their old unit.
  to.xp = blendXp(to.soldiers, to.xp, n, from.xp * 0.85);
  to.soldiers += n;
  from.soldiers -= n;
  return n;
}
