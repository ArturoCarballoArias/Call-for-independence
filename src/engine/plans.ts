import { B } from './balance';
import { payer } from './economy';
import { powerOf, qualityOf } from './experience';
import type { RebelAction } from './rebellion';
import type { AmbushGoal, Division, GameState, PendingAttack, Terrain } from './types';
import { clamp, divisionsAt, hasPerk, isExposed, strongholdOf } from './util';
import { rebelPowerBonus, type EngageOptions } from './war';

/**
 * Who fights whom, and how, if the active band takes an action. Shared by perform() and the forecasts
 * so the estimate the player sees is always the battle that would be fought.
 */
export interface BattlePlan {
  attackers: Division[];
  defenders: Division[];
  provinceId: number;
  opt: EngageOptions;
  /** Ambushes: chance the target spots the band and the ambush becomes an open fight. Risings: chance the plot leaks. */
  spotChance?: number;
}

/** Crown units able to fight in a place (those holding out in a stronghold only fight if it is stormed). */
const crownAt = (g: GameState, pid: number, place: Division['location']) => divisionsAt(g, pid, place, 'crown').filter((d) => d.soldiers > 0 && d.fortified === undefined);
/** Crown units holding out in a settlement's stronghold. */
export const holdingOut = (g: GameState, pid: number) => divisionsAt(g, pid, 'settlement', 'crown').filter((d) => d.soldiers > 0 && d.fortified !== undefined);

/** 0 for a Green band, 1 for an Elite one: how much experience helps in ambushes and retreats. */
export function skillOf(d: Division): number {
  return clamp((qualityOf(d.xp) - 0.7) / 0.75, 0, 1);
}

/** Experienced men are quieter, steadier and quicker: this scales spotting and retreat failure (1.15 Green → 0.55 Elite). */
const xpCare = (d: Division) => 1.15 - 0.6 * skillOf(d);

/** How deep into a column a strike reaches: defenders who can fight back, as a multiple of the band's men. */
export function ambushReach(g: GameState, b: Division): number {
  return B.ambushReach + B.ambushReachDoctrine * (g.upgrades.ambush ?? 0) + B.ambushReachXp * skillOf(b);
}

/** Chance a marching column notices an ambush before it is sprung. */
export function ambushSpotChance(g: GameState, b: Division, t: Division): number {
  // A hunting army that knows where you are is hard to surprise, and so is a column that was ambushed lately.
  const wary = (t.task.type === 'hunt' && g.intel.sightings[b.id]?.provinceId === b.provinceId) || (t.wary ?? 0) > 0;
  const scouts = hasPerk(g, 'scouts') ? 0.6 : 1;
  // Many men are hard to keep quiet in the undergrowth.
  const size = clamp(0.7 + b.soldiers / 600, 0.7, 1.6);
  // A big column throws out more outriders.
  const outriders = clamp(0.8 + t.soldiers / 3000, 0.8, 1.5);
  return clamp((wary ? B.ambushSpotWary : B.ambushSpot) * scouts * size * outriders * xpCare(b) * (1 - 0.12 * (g.upgrades.shadows ?? 0)), 0.02, 0.9);
}

/** Chance a rising is betrayed before it starts: loyal towns talk, and many men are hard to keep secret. */
export function risingLeakChance(g: GameState, b: Division): number {
  const p = g.provinces[b.provinceId];
  const loyalty = 1.5 - p.sympathy / 100;
  const size = clamp(0.7 + b.soldiers / 300, 0.7, 1.6);
  return clamp(B.risingLeak * loyalty * size * xpCare(b) * (1 - 0.12 * (g.upgrades.shadows ?? 0)), 0.03, 0.85);
}

/** The options for the open battle an ambush turns into when the column spots it. */
export function openBattle(opt: EngageOptions): EngageOptions {
  return { ...opt, ambush: false, hitAndRun: false, maxRounds: undefined, killShare: undefined };
}

/** The treasury that pays a Crown division: the King's or its governor's. */
function treasuryOf(g: GameState, d: Division): { get: () => number; add: (n: number) => void } {
  const who = payer(d);
  if (who === 'crown' || who === 'rebel') return { get: () => g.kingdom.treasury, add: (n) => (g.kingdom.treasury += n) };
  return { get: () => g.states[who].treasury, add: (n) => (g.states[who].treasury += n) };
}

/**
 * What a sprung ambush with this goal takes from the column. `hitShare` is the share of the column put out of action;
 * a quarter or more gives the full effect. Shared by the action and its forecast.
 */
export function ambushReward(g: GameState, b: Division, t: Division, start: number, hitShare: number, goal: AmbushGoal): { coin: number; burned: number } {
  // Veterans know where the paymaster rides; Ambush Doctrine teaches the rest.
  const s = clamp(hitShare * 4, 0.3, 1) * (1 + 0.25 * (g.upgrades.ambush ?? 0)) * (0.8 + 0.4 * skillOf(b));
  const chest = Math.max(0, treasuryOf(g, t).get());
  if (goal === 'plunder') {
    const carry = (b.soldiers * 5 + 25) * (hasPerk(g, 'foragers') ? 1.4 : 1);
    return { coin: Math.round(Math.min(carry, chest, start * B.plunderPerMan * s)), burned: 0 };
  }
  if (goal === 'burn') return { coin: 0, burned: Math.round(Math.min(chest, start * B.burnPerMan * s)) };
  return { coin: 0, burned: 0 };
}

/** Apply an ambush reward: coin moves from the column's paymaster to the rebels, or goes up in smoke. */
export function applyAmbushReward(g: GameState, t: Division, reward: { coin: number; burned: number }): void {
  const tr = treasuryOf(g, t);
  tr.add(-reward.coin - reward.burned);
  g.rebellion.coin += reward.coin;
  if (reward.burned > 0) {
    t.morale = clamp(t.morale - B.burnMorale, 5, 100);
    // Without food or powder a column turns back to resupply; a unit at home cannot refill its ranks for a while.
    if (t.task.type !== 'home') t.task = { type: 'return' };
    else t.unsupplied = B.burnUnsupplied;
  }
}

export function battlePlan(g: GameState, b: Division, a: RebelAction): BattlePlan | null {
  const p = g.provinces[b.provinceId];
  const s = p.settlement;
  switch (a.type) {
    case 'raidCountryside': {
      const defenders = crownAt(g, p.id, 'outskirts');
      return defenders.length ? { attackers: [b], defenders, provinceId: p.id, opt: { ambush: true, hitAndRun: true, raid: true, maxRounds: 3, title: `Raid on the farms of ${p.name}` } } : null;
    }
    case 'raidSettlement': {
      const defenders = crownAt(g, p.id, 'settlement');
      if (!defenders.length) return null;
      // From inside, the raiders strike by surprise like a rising. From outside, the watch sees them coming and holds the walls.
      const inside = b.location === 'settlement';
      return {
        attackers: [b],
        defenders,
        provinceId: p.id,
        opt: inside
          ? { ambush: true, rising: true, hitAndRun: true, raid: true, maxRounds: 3, title: `Raid on ${s.name}` }
          : { siege: s.walls > 0, homeGround: true, hitAndRun: true, raid: true, maxRounds: 3, title: `Raid on ${s.name}` },
      };
    }
    case 'attack': {
      if (a.targetId !== undefined) {
        const t = g.divisions.find((d) => d.id === a.targetId);
        return t ? { attackers: [b], defenders: [t], provinceId: p.id, opt: { title: `Battle of ${p.name}` } } : null;
      }
      if (p.controller === 'crown') {
        const defenders = crownAt(g, p.id, 'settlement');
        const keep = holdingOut(g, p.id);
        if (!defenders.length && keep.length) {
          // Only the stronghold still holds out: storm it.
          const st = strongholdOf(p);
          return { attackers: [b], defenders: keep, provinceId: p.id, opt: { siege: true, walls: st.walls, capture: true, title: `Storming the ${st.name} of ${s.name}` } };
        }
        if (!defenders.length) return null;
        // Striking from inside the walls, unseen, is a rising in the streets: no walls, and surprise.
        const inside = b.location === 'settlement';
        const rising = inside && !isExposed(b);
        const siege = !inside && s.walls > 0;
        return {
          attackers: [b],
          defenders,
          provinceId: p.id,
          opt: { siege, ambush: rising, rising: inside, capture: true, title: rising ? `Rising in ${s.name}` : siege ? `Assault on ${s.name}` : `Battle of ${s.name}` },
          spotChance: rising ? risingLeakChance(g, b) : undefined,
        };
      }
      const defenders = crownAt(g, p.id, b.location);
      return defenders.length ? { attackers: [b], defenders, provinceId: p.id, opt: { title: `Battle of ${p.name}` } } : null;
    }
    case 'ambush': {
      const t = g.divisions.find((d) => d.id === a.targetId);
      if (!t) return null;
      const goal = a.goal ?? 'kill';
      return {
        attackers: [b],
        defenders: [t],
        provinceId: t.provinceId,
        // Inside a town there is no column strung out on a road: the surprise is that of a rising.
        opt: { ambush: true, hitAndRun: true, rising: t.location === 'settlement', maxRounds: B.ambushRounds, reach: ambushReach(g, b), killShare: goal === 'kill' ? B.ambushKillShare : undefined, title: t.location === 'settlement' ? `Strike in ${g.provinces[t.provinceId].settlement.name}` : `Ambush at ${g.provinces[t.provinceId].name}` },
        spotChance: ambushSpotChance(g, b, t),
      };
    }
    default:
      return null;
  }
}

/** Chance a hidden band is noticed slipping into a Crown-held settlement. */
export function sneakChance(g: GameState, b: Division): number {
  const p = g.provinces[b.provinceId];
  const watch = crownAt(g, p.id, 'settlement').reduce((a, d) => a + d.soldiers, 0);
  // Many men are harder to hide; a big town is easier to blend into; a strong watch sees more.
  const crowd = b.soldiers / (b.soldiers + p.settlement.pop * 0.05);
  const guard = 0.7 + Math.min(0.6, watch / (watch + b.soldiers * 3 + 1));
  const friends = 1 - p.sympathy / 150;
  const skill = (hasPerk(g, 'scouts') ? 0.8 : 1) * (1 - 0.1 * (g.upgrades.shadows ?? 0));
  return clamp((0.05 + 0.6 * crowd) * guard * friends * skill, 0.03, 0.9);
}

/** The forces still involved in a pending Crown attack (null if it can no longer happen). */
export function pendingForces(g: GameState, pa: PendingAttack): { band: Division; attackers: Division[]; garrisons: Division[] } | null {
  const band = g.divisions.find((d) => d.id === pa.bandId);
  const attackers = pa.attackerIds.map((id) => g.divisions.find((d) => d.id === id)).filter((d): d is Division => !!d && d.provinceId === pa.provinceId && d.soldiers > 0);
  if (!band || band.provinceId !== pa.provinceId || !attackers.length) return null;
  const garrisons = divisionsAt(g, pa.provinceId, pa.location, 'rebel').filter((d) => d.kind === 'rebelGarrison' && d.soldiers > 0);
  return { band, attackers, garrisons };
}

const COVER: Record<Terrain, number> = { plains: 1, forest: 0.7, hills: 0.75, marsh: 0.7 };

/** Chance that a retreat behind a rearguard of `rearguard` men fails and the whole band is caught. */
export function retreatOdds(g: GameState, pa: PendingAttack, rearguard: number): number {
  const f = pendingForces(g, pa);
  if (!f) return 0;
  const p = g.provinces[pa.provinceId];
  const b = f.band;
  const n = clampRearguard(b, rearguard);
  const enemy = Math.max(1, powerOf(f.attackers));
  let screen = (n * qualityOf(b.xp) * (0.45 + b.morale / 180) + powerOf(f.garrisons)) * rebelPowerBonus(g);
  if (pa.siege) screen *= 1 + 0.4 * p.settlement.walls;
  const cover = Math.min(1, (screen / enemy) * 4);
  // A big column is slow to get away; friendly villagers hide stragglers.
  const size = clamp(0.7 + (b.soldiers - n) / 600, 0.7, 1.5);
  // Veterans fall back in order; Escape Routes are paths scouted in advance.
  const drill = xpCare(b) * (1 - 0.15 * (g.upgrades.escape ?? 0));
  return clamp((B.retreatBase - B.retreatCover * cover) * COVER[p.terrain] * size * (1 - p.sympathy / 250) * drill, 0.03, 0.9);
}

/** Chance that a band fresh from a victory gets away from the next army whole, before it closes in. */
export function escapeChance(g: GameState, pa: PendingAttack): number {
  const f = pendingForces(g, pa);
  if (!f) return 1;
  const p = g.provinces[pa.provinceId];
  const size = clamp(0.7 + f.band.soldiers / 600, 0.7, 1.5);
  const drill = xpCare(f.band) * (1 - 0.15 * (g.upgrades.escape ?? 0));
  return 1 - clamp(B.escapeFail * COVER[p.terrain] * size * (1 - p.sympathy / 250) * drill, 0.05, 0.85);
}

/** The smallest rearguard that can cover a retreat (B.minRearguard of the band). */
export function minRearguard(b: Division): number {
  return Math.min(b.soldiers, Math.ceil(b.soldiers * B.minRearguard));
}

export function clampRearguard(b: Division, n: number): number {
  return clamp(Math.floor(n), minRearguard(b), b.soldiers);
}
