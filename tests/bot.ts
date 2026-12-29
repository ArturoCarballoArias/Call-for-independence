import { endTurn, newGame } from '../src/engine/game';
import { blocked, perform, resolveAttack, type AttackChoice, type RebelAction } from '../src/engine/rebellion';
import { ambushReach, ambushSpotChance, minRearguard, pendingForces } from '../src/engine/plans';
import { powerOf } from '../src/engine/experience';
import type { PendingAttack } from '../src/engine/types';
import { rebelRecruitable } from '../src/engine/recruitment';
import type { GameState, UpgradeLevels } from '../src/engine/types';
import { band, divisionsAt, divisionsIn, isExposed, neighborsOf } from '../src/engine/util';
import { qualityOf } from '../src/engine/experience';
import { choosePerk } from '../src/engine/perks';

const power = (g: GameState, pid: number, side: 'crown' | 'rebel', fieldOnly = false) =>
  divisionsIn(g, pid, side)
    .filter((d) => !fieldOnly || d.command !== 'garrison')
    .reduce((a, d) => a + d.soldiers * qualityOf(d.xp), 0);

/** A simple, cautious rebel commander used to test balance. */
export function botAction(g: GameState): RebelAction {
  const b = band(g)!;
  const p = g.provinces[b.provinceId];
  const mine = b.soldiers * qualityOf(b.xp);
  const try_ = (a: RebelAction) => (blocked(g, a) ? null : a);

  // Danger: a hunting army here or next door.
  const leave = b.location === 'settlement' ? ({ type: 'leaveSettlement' } as const) : null;
  const threats = g.divisions.filter((d) => d.side === 'crown' && d.task.type === 'hunt' && (d.provinceId === p.id || neighborsOf(p.id).includes(d.provinceId)));
  for (const t of threats) {
    if (t.soldiers * qualityOf(t.xp) < mine * 1.8) {
      const a = try_({ type: 'ambush', targetId: t.id });
      if (a) return a;
    }
  }
  if (threats.length) {
    const safe = neighborsOf(p.id)
      .filter((n) => !threats.some((t) => t.provinceId === n) && power(g, n, 'crown', true) === 0)
      .sort((x, y) => g.provinces[y].sympathy - g.provinces[x].sympathy)[0];
    if (safe !== undefined) return leave ?? { type: 'move', to: safe };
    return { type: 'hide' };
  }
  // Take weakly held settlements.
  const enemy = power(g, p.id, 'crown') * (1 + 0.4 * p.settlement.walls);
  if (p.controller === 'crown' && mine > enemy * 1.5 && b.soldiers > 20) return { type: 'attack' };
  if (p.controller === 'rebel' && b.soldiers > 200 && !divisionsIn(g, p.id, 'rebel').some((d) => d.kind === 'rebelGarrison')) {
    const a = try_({ type: 'detach', count: Math.floor(b.soldiers * 0.15) });
    if (a) perform(g, a);
  }
  if (rebelRecruitable(g, p) > 8 && g.rebellion.coin > 40) return { type: 'recruit' };
  if (g.rebellion.coin < 50 && p.controller === 'crown' && b.soldiers > 10) return { type: 'raidCountryside' };
  if (p.sympathy < 40) return { type: 'agitate' };
  // Move toward a weak neighbour.
  const target = neighborsOf(p.id)
    .map((n) => ({ n, e: power(g, n, 'crown') * (1 + 0.4 * g.provinces[n].settlement.walls) - g.provinces[n].sympathy }))
    .sort((x, y) => x.e - y.e)[0];
  if (target && g.turn % 3 === 0) return leave ?? { type: 'move', to: target.n };
  return { type: 'agitate' };
}

/**
 * An aggressive raider, closer to how a person plays the new rules: ambush and plunder whatever it can reach while
 * hidden, slip away when exposed and lie low elsewhere, recruit and take weak towns in between.
 */
export function raiderAction(g: GameState): RebelAction {
  const b = band(g)!;
  const p = g.provinces[b.provinceId];
  const mine = b.soldiers * qualityOf(b.xp);
  const try_ = (a: RebelAction) => (blocked(g, a) ? null : a);
  const leave = b.location === 'settlement' ? ({ type: 'leaveSettlement' } as const) : null;

  if (isExposed(b)) {
    const safe = neighborsOf(p.id)
      .filter((n) => power(g, n, 'crown', true) === 0)
      .sort((x, y) => g.provinces[y].sympathy - g.provinces[x].sympathy)[0];
    if (safe !== undefined) return leave ?? { type: 'move', to: safe };
    return { type: 'hide' };
  }
  // Strike anything within reach that is not too big for the band.
  const reach = ambushReach(g, b);
  const targets = g.divisions
    .filter((d) => d.side === 'crown' && d.soldiers > 0 && !blocked(g, { type: 'ambush', targetId: d.id }))
    .filter((d) => d.soldiers <= b.soldiers * reach * 1.5 && ambushSpotChance(g, b, d) < 0.45)
    .sort((x, y) => x.soldiers - y.soldiers);
  if (targets.length && b.soldiers >= 20) {
    const t = targets[0];
    const goal = g.rebellion.coin < 80 ? 'plunder' : t.task.type === 'hunt' ? 'burn' : 'kill';
    return { type: 'ambush', targetId: t.id, goal };
  }
  const enemy = power(g, p.id, 'crown') * (1 + 0.4 * p.settlement.walls);
  if (p.controller === 'crown' && mine > enemy * 1.5 && b.soldiers > 20) return { type: 'attack' };
  if (rebelRecruitable(g, p) > 8 && g.rebellion.coin > 40) return { type: 'recruit' };
  if (g.rebellion.coin < 50 && p.controller === 'crown' && b.soldiers > 10 && !divisionsAt(g, p.id, 'outskirts', 'crown').length) return try_({ type: 'raidCountryside' }) ?? { type: 'agitate' };
  if (p.sympathy < 40) return { type: 'agitate' };
  const next = neighborsOf(p.id).sort((x, y) => g.provinces[y].sympathy - g.provinces[x].sympathy)[0];
  if (g.turn % 3 === 0) return leave ?? { type: 'move', to: next };
  return { type: 'agitate' };
}

export type BotStyle = 'cautious' | 'raider';

/** Stand when the odds look fair, otherwise slip away behind a small rearguard. */
export function botAnswer(g: GameState, pa: PendingAttack): AttackChoice {
  const f = pendingForces(g, pa);
  if (!f) return { type: 'fight' };
  const mine = powerOf([f.band, ...f.garrisons]);
  if (pa.escape === 'open' && powerOf(f.attackers) > mine * 1.3) return { type: 'escape' };
  return powerOf(f.attackers) > mine * 1.3 ? { type: 'retreat', rearguard: Math.max(minRearguard(f.band), Math.floor(f.band.soldiers * 0.15)) } : { type: 'fight' };
}

export function answerAttacks(g: GameState): void {
  while (g.pendingAttacks.length && g.status === 'playing') resolveAttack(g, g.pendingAttacks[0].id, botAnswer(g, g.pendingAttacks[0]));
}

export function playRun(seed: number, upgrades: UpgradeLevels = {}, maxTurns = 300, style: BotStyle = 'cautious') {
  const decide = style === 'raider' ? raiderAction : botAction;
  const start = (seed * 7) % 40;
  const g = newGame(start, upgrades, seed);
  while (g.status === 'playing' && g.turn <= maxTurns) {
    answerAttacks(g);
    while (g.rebellion.actionsLeft > 0 && g.status === 'playing') {
      if (g.rebellion.perkChoices) choosePerk(g, g.rebellion.perkChoices[0]);
      const r = perform(g, decide(g));
      if (!r.ok) perform(g, { type: 'hide' });
    }
    endTurn(g);
    if (g.rebellion.perkChoices) choosePerk(g, g.rebellion.perkChoices[0]);
  }
  return g;
}
