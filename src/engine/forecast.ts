import { fight, isWin } from './battle';
import { tierOf } from './experience';
import { ambushReward, battlePlan, openBattle, pendingForces, type BattlePlan } from './plans';
import type { RebelAction } from './rebellion';
import { rebelRecruitable, rebelRecruitCost, RECRUIT_ROLL } from './recruitment';
import { Rng } from './rng';
import type { Division, GameState, PendingAttack, Tier } from './types';
import { activeBand } from './util';
import { battleOptions, type EngageOptions } from './war';

/** Odds and likely losses of a battle, from the attacker's point of view. Never changes the game. */
export interface BattleForecast {
  win: number;
  draw: number;
  loss: number;
  attackerMen: number;
  defenderMen: number;
  attackerTier: Tier;
  defenderTier: Tier;
  /** Median men put out of action (killed, wounded or captured). */
  attackerLoss: number;
  defenderLoss: number;
}

const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
const men = (ds: Division[]) => ds.reduce((a, d) => a + d.soldiers, 0);
const tierOfSide = (ds: Division[]) => tierOf(men(ds) > 0 ? ds.reduce((a, d) => a + d.soldiers * d.xp, 0) / men(ds) : 0);

/**
 * Simulate a battle many times on copies of the divisions, with an RNG of its own seeded from the game,
 * so the same state always gives the same forecast and the game's RNG is never advanced.
 */
export function forecastBattle(g: GameState, attackers: Division[], defenders: Division[], provinceId: number, opt: EngageOptions = {}, sims = 200): BattleForecast {
  const o = battleOptions(g, attackers, defenders, provinceId, opt);
  const rng = new Rng({ rngState: (g.rngState ^ 0x5bd1e995) | 0 });
  let win = 0;
  let draw = 0;
  const aLoss: number[] = [];
  const dLoss: number[] = [];
  for (let i = 0; i < sims; i++) {
    const r = fight(copy(attackers), copy(defenders), o, rng);
    if (isWin(r.outcome)) win++;
    else if (r.outcome === 'stalemate') draw++;
    aLoss.push(r.attacker.start - r.attacker.end);
    dLoss.push(r.defender.start - r.defender.end);
  }
  return {
    win: win / sims,
    draw: draw / sims,
    loss: (sims - win - draw) / sims,
    attackerMen: men(attackers),
    defenderMen: men(defenders),
    attackerTier: tierOfSide(attackers),
    defenderTier: tierOfSide(defenders),
    attackerLoss: median(aLoss),
    defenderLoss: median(dLoss),
  };
}

export interface ActionForecast {
  plan: BattlePlan;
  battle: BattleForecast;
  /** Ambushes and risings: chance it is spotted or betrayed. `battle` is then the surprise attack and `open` the fight without surprise. */
  spotChance: number;
  open?: BattleForecast;
  /** Ambushes and risings: both cases together, weighted by `spotChance`. This is the honest summary of the action. */
  overall?: BattleForecast;
  /** Ambushes: what the goal is expected to bring if the ambush is sprung. */
  reward?: { coin: number; burned: number };
}

/** Two possible battles as one estimate: `b` happens with chance `p`, `a` otherwise. */
export function mixForecasts(a: BattleForecast, b: BattleForecast, p: number): BattleForecast {
  const mix = (x: number, y: number) => x * (1 - p) + y * p;
  return {
    ...a,
    win: mix(a.win, b.win),
    draw: mix(a.draw, b.draw),
    loss: mix(a.loss, b.loss),
    attackerLoss: Math.round(mix(a.attackerLoss, b.attackerLoss)),
    defenderLoss: Math.round(mix(a.defenderLoss, b.defenderLoss)),
  };
}

/** What the active band would face if it took this action now (null if no battle would be fought). */
export function forecastAction(g: GameState, a: RebelAction): ActionForecast | null {
  const b = activeBand(g);
  if (!b) return null;
  const plan = battlePlan(g, b, a);
  if (!plan) return null;
  const f = forecastBattle(g, plan.attackers, plan.defenders, plan.provinceId, plan.opt);
  const open = plan.spotChance !== undefined ? forecastBattle(g, plan.attackers, plan.defenders, plan.provinceId, openBattle(plan.opt)) : undefined;
  const spot = plan.spotChance ?? 0;
  const overall = open ? mixForecasts(f, open, spot) : undefined;
  if (a.type !== 'ambush') return { plan, battle: f, spotChance: spot, open, overall };
  const t = plan.defenders[0];
  const reward = ambushReward(g, b, t, f.defenderMen, f.defenderLoss / Math.max(1, f.defenderMen), a.goal ?? 'kill');
  return { plan, battle: f, spotChance: spot, open, overall, reward };
}

export interface RecruitForecast {
  /** Men expected to answer the call: between min and max. */
  min: number;
  max: number;
  costEach: number;
  /** Most men the rebellion's coin can pay for. */
  affordable: number;
}

export function forecastRecruit(g: GameState): RecruitForecast {
  const b = activeBand(g);
  const p = b ? g.provinces[b.provinceId] : null;
  const expected = p ? rebelRecruitable(g, p) : 0;
  const costEach = rebelRecruitCost(g);
  return {
    min: Math.floor(expected * RECRUIT_ROLL.min),
    max: Math.floor(expected * RECRUIT_ROLL.max),
    costEach,
    affordable: Math.floor(g.rebellion.coin / costEach),
  };
}

/** The battle a band would fight if it stood against a pending Crown attack (Crown attacking). */
export function forecastStand(g: GameState, pa: PendingAttack): BattleForecast | null {
  const f = pendingForces(g, pa);
  if (!f) return null;
  const defenders = [f.band, ...f.garrisons].filter((d) => d.soldiers > 0);
  if (!defenders.length) return null;
  return forecastBattle(g, f.attackers, defenders, pa.provinceId, { siege: pa.siege });
}
