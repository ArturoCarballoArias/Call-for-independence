import { endTurn, newGame } from '../src/engine/game';
import { blocked, perform, type RebelAction } from '../src/engine/rebellion';
import { rebelRecruitable } from '../src/engine/recruitment';
import type { GameState, UpgradeLevels } from '../src/engine/types';
import { band, divisionsIn, neighborsOf } from '../src/engine/util';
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
    if (safe !== undefined) return { type: 'move', to: safe };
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
  if (target && g.turn % 3 === 0) return { type: 'move', to: target.n };
  return { type: 'agitate' };
}

export function playRun(seed: number, upgrades: UpgradeLevels = {}, maxTurns = 300) {
  const start = (seed * 7) % 40;
  const g = newGame(start, upgrades, seed);
  while (g.status === 'playing' && g.turn <= maxTurns) {
    while (g.rebellion.actionsLeft > 0 && g.status === 'playing') {
      if (g.rebellion.perkChoices) choosePerk(g, g.rebellion.perkChoices[0]);
      const r = perform(g, botAction(g));
      if (!r.ok) perform(g, { type: 'hide' });
    }
    endTurn(g);
    if (g.rebellion.perkChoices) choosePerk(g, g.rebellion.perkChoices[0]);
  }
  return g;
}
