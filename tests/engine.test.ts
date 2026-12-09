import { describe, expect, it } from 'vitest';
import { createWorld } from '../src/engine/world/generate';
import { getGeometry } from '../src/engine/world/geometry';
import { blendXp, tierOf } from '../src/engine/experience';
import { fight } from '../src/engine/battle';
import { seededRng } from '../src/engine/rng';
import { newGame, endTurn } from '../src/engine/game';
import { perform } from '../src/engine/rebellion';
import { recruitRebels, transferSoldiers } from '../src/engine/recruitment';
import { summarizeEconomy } from '../src/engine/economy';
import type { Division, GameState } from '../src/engine/types';
import { band, totalPop } from '../src/engine/util';
import { answerAttacks } from './bot';

const people = (g: GameState) =>
  g.provinces.reduce((a, p) => a + totalPop(p), 0) + g.divisions.reduce((a, d) => a + d.soldiers + d.wounded, 0) + g.dead;

const div = (over: Partial<Division>): Division => ({
  id: 1, name: 'X', side: 'crown', command: 'state', kind: 'stateDivision', stateId: 1, homeProvinceId: 0, provinceId: 0,
  location: 'outskirts', soldiers: 1000, wounded: 0, xp: 300, morale: 80, targetStrength: 1000, task: { type: 'home' }, ...over,
});

describe('world', () => {
  it('is identical every time', () => {
    expect(JSON.stringify(createWorld())).toBe(JSON.stringify(createWorld()));
  });
  it('is one connected landmass with states, provinces and settlements', () => {
    const geo = getGeometry();
    const seen = new Set([0]);
    const q = [0];
    while (q.length) for (const n of geo.provinces[q.shift()!].neighbors) if (!seen.has(n)) (seen.add(n), q.push(n));
    expect(seen.size).toBe(geo.provinces.length);
    const w = createWorld();
    expect(w.states.length).toBe(7);
    for (const s of w.states) expect(w.provinces.filter((p) => p.stateId === s.id).length).toBeGreaterThanOrEqual(3);
    expect(w.provinces.filter((p) => p.settlement.kind === 'capital').length).toBe(1);
    // every settlement has a garrison
    for (const p of w.provinces) expect(w.divisions.some((d) => d.command === 'garrison' && d.homeProvinceId === p.id)).toBe(true);
  });
  it('the crown can afford its army', () => {
    const g = newGame(5, {}, 1);
    const e = summarizeEconomy(g);
    const income = e.crownIncome + e.stateIncome.reduce((a, b) => a + b, 0);
    const upkeep = e.crownUpkeep + e.stateUpkeep.reduce((a, b) => a + b, 0);
    expect(income).toBeGreaterThan(upkeep);
  });
});

describe('experience', () => {
  it('recruits dilute experience', () => {
    expect(blendXp(100, 500, 100, 0)).toBe(250);
    expect(tierOf(500)).toBe('Veteran');
    expect(tierOf(blendXp(100, 500, 100, 0))).toBe('Regular');
  });
  it('reinforcements from another unit blend experience', () => {
    const a = div({ id: 1, soldiers: 500, xp: 600 });
    const b = div({ id: 2, soldiers: 500, xp: 100 });
    transferSoldiers(a, b, 200);
    expect(a.soldiers).toBe(300);
    expect(b.soldiers).toBe(700);
    expect(b.xp).toBeGreaterThan(100);
    expect(b.xp).toBeLessThan(600);
  });
});

describe('battle', () => {
  const run = (a: Partial<Division>, d: Partial<Division>, seeds = 200, opts = {}) => {
    const outcomes: Record<string, number> = {};
    for (let s = 1; s <= seeds; s++) {
      const r = fight([div({ id: 1, ...a })], [div({ id: 2, ...d })], { terrain: 'plains', walls: 0, ambush: false, attackerName: 'A', defenderName: 'D', ...opts }, seededRng(s));
      outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
    }
    return outcomes;
  };
  it('even fights produce a spread of results', () => {
    const o = run({}, {});
    expect(Object.keys(o).length).toBeGreaterThanOrEqual(3);
  });
  it('numbers and quality matter', () => {
    const big = run({ soldiers: 3000 }, { soldiers: 1000 });
    expect((big.decisive_victory ?? 0) + (big.victory ?? 0) + (big.pyrrhic_victory ?? 0)).toBeGreaterThan(170);
    const vets = run({ xp: 750 }, { xp: 20 });
    const greens = run({ xp: 20 }, { xp: 750 });
    const wins = (o: Record<string, number>) => (o.decisive_victory ?? 0) + (o.victory ?? 0) + (o.pyrrhic_victory ?? 0);
    expect(wins(vets)).toBeGreaterThan(wins(greens) + 100);
  });
  it('ambushes let a small band beat a larger column sometimes', () => {
    const o = run({ soldiers: 300, xp: 200 }, { soldiers: 700 }, 200, { ambush: true });
    const wins = (o.decisive_victory ?? 0) + (o.victory ?? 0) + (o.pyrrhic_victory ?? 0);
    expect(wins).toBeGreaterThan(30);
    expect(wins).toBeLessThan(195);
  });
  it('walls make assaults hard', () => {
    const o = run({ soldiers: 1500 }, { soldiers: 1000 }, 200, { walls: 2 });
    const wins = (o.decisive_victory ?? 0) + (o.victory ?? 0) + (o.pyrrhic_victory ?? 0);
    expect(wins).toBeLessThan(100);
  });
  it('conserves soldiers: killed + wounded + captured + remaining = start', () => {
    const a = div({ id: 1, soldiers: 800 });
    const d = div({ id: 2, soldiers: 900 });
    const r = fight([a], [d], { terrain: 'forest', walls: 0, ambush: false, attackerName: 'A', defenderName: 'D' }, seededRng(9));
    for (const [s, x] of [[r.attacker, a], [r.defender, d]] as const) {
      expect(s.killed + s.captured + x.wounded + x.soldiers).toBe(s.start);
    }
  });
});

describe('population ledger', () => {
  it('people are never created or lost outside of war', () => {
    const g = newGame(10, {}, 42);
    const before = people(g);
    const b = band(g)!;
    g.rebellion.coin = 10000;
    recruitRebels(g, b, g.provinces[b.provinceId]);
    for (let t = 0; t < 25 && g.status === 'playing'; t++) {
      answerAttacks(g);
      perform(g, { type: t % 3 === 0 ? 'agitate' : t % 3 === 1 ? 'recruit' : 'attack' });
      endTurn(g);
    }
    expect(people(g)).toBe(before);
  });
});
