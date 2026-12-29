import { describe, expect, it } from 'vitest';
import { moveAndFight } from '../src/engine/ai';
import { fight } from '../src/engine/battle';
import { forecastAction, forecastRecruit, forecastStand } from '../src/engine/forecast';
import { endTurn, migrate, newGame, SAVE_VERSION } from '../src/engine/game';
import { ambushReach, ambushSpotChance, battlePlan, minRearguard, retreatOdds, sneakChance } from '../src/engine/plans';
import { exposureStatus } from '../src/ui/format';
import { blocked, perform, resolveAttack } from '../src/engine/rebellion';
import { seededRng } from '../src/engine/rng';
import { engage, holdOut } from '../src/engine/war';
import { recover } from '../src/engine/ai';
import { huntThreat, intelLevel } from '../src/engine/intel';
import { divisionOutlook } from '../src/engine/outlook';
import type { Division, GameState } from '../src/engine/types';
import { band, divisionsAt, isExposed, neighborsOf, totalPop } from '../src/engine/util';

const people = (g: GameState) =>
  g.provinces.reduce((a, p) => a + totalPop(p), 0) + g.divisions.reduce((a, d) => a + d.soldiers + d.wounded, 0) + g.dead;

/** A fresh game with a band of `men` and a Crown column of `crown` men in the band's outskirts. */
function standoff(seed: number, men = 120, crown = 400): { g: GameState; b: Division; c: Division } {
  const g = newGame(10, {}, seed);
  const b = band(g)!;
  b.soldiers = men;
  const c = g.divisions.find((d) => d.kind === 'stateDivision')!;
  c.provinceId = b.provinceId;
  c.location = 'outskirts';
  c.soldiers = crown;
  c.task = { type: 'return' };
  c.homeProvinceId = b.provinceId; // already home: it will not march off
  return { g, b, c };
}

describe('settlements and outskirts', () => {
  it('Crown units start inside settlements and the band in the outskirts', () => {
    const g = newGame(10, {}, 1);
    expect(g.divisions.filter((d) => d.side === 'crown').every((d) => d.location === 'settlement')).toBe(true);
    expect(band(g)!.location).toBe('outskirts');
    expect(band(g)!.exposure).toBe(0);
  });

  it('a band must leave the settlement before marching away', () => {
    const g = newGame(10, {}, 2);
    const b = band(g)!;
    g.provinces[b.provinceId].controller = 'rebel';
    g.rebellion.actionsLeft = 5;
    expect(perform(g, { type: 'enterSettlement' }).ok).toBe(true);
    expect(b.location).toBe('settlement');
    expect(blocked(g, { type: 'move', to: neighborsOf(b.provinceId)[0] })).toMatch(/Leave/);
    perform(g, { type: 'leaveSettlement' });
    expect(perform(g, { type: 'move', to: neighborsOf(10)[0] }).ok).toBe(true);
    expect(b.location).toBe('outskirts');
  });

  it('a hidden band can sneak into a Crown settlement, an exposed one cannot', () => {
    const g = newGame(10, {}, 3);
    const b = band(g)!;
    const chance = sneakChance(g, b);
    expect(chance).toBeGreaterThan(0);
    expect(chance).toBeLessThan(1);
    b.exposure = 80;
    expect(blocked(g, { type: 'enterSettlement' })).toMatch(/exposed/);
    b.exposure = 0;
    perform(g, { type: 'enterSettlement' });
    expect(b.location).toBe('settlement');
    expect(b.exposure).toBeGreaterThan(0);
  });

  it('marching to another province carries only part of the exposure', () => {
    const g = newGame(10, {}, 4);
    const b = band(g)!;
    b.exposure = 80;
    perform(g, { type: 'move', to: neighborsOf(10)[0] });
    expect(isExposed(b)).toBe(false);
  });
});

describe('recruiting', () => {
  it('raises a number within the forecast range, never more than asked', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = newGame(10, {}, seed);
      g.rebellion.coin = 100000;
      g.provinces[10].sympathy = 80;
      const f = forecastRecruit(g);
      const b = band(g)!;
      const before = b.soldiers;
      perform(g, { type: 'recruit' });
      const n = b.soldiers - before;
      expect(n).toBeGreaterThanOrEqual(f.min);
      expect(n).toBeLessThanOrEqual(f.max);
    }
    const g = newGame(10, {}, 9);
    g.rebellion.coin = 100000;
    g.provinces[10].sympathy = 80;
    const before = band(g)!.soldiers;
    perform(g, { type: 'recruit', max: 3 });
    expect(band(g)!.soldiers - before).toBeLessThanOrEqual(3);
  });
});

describe('forecasts', () => {
  it('are deterministic and never touch the game', () => {
    const { g, c } = standoff(5);
    const before = JSON.stringify(g);
    const a = forecastAction(g, { type: 'ambush', targetId: c.id })!;
    const b = forecastAction(g, { type: 'ambush', targetId: c.id })!;
    expect(JSON.stringify(g)).toBe(before);
    expect(a.battle).toEqual(b.battle);
    expect(a.battle.win + a.battle.draw + a.battle.loss).toBeCloseTo(1);
    expect(a.battle.attackerMen).toBe(120);
    expect(a.battle.defenderMen).toBe(400);
  });
  it('a raid on an empty countryside needs no battle', () => {
    const g = newGame(10, {}, 6);
    expect(forecastAction(g, { type: 'raidCountryside' })).toBeNull();
    expect(forecastAction(g, { type: 'raidSettlement' })).not.toBeNull();
  });
});

describe('Crown attacks', () => {
  it('a band that is not exposed is left alone, even next to an army', () => {
    const { g } = standoff(7);
    moveAndFight(g);
    expect(g.pendingAttacks).toHaveLength(0);
    expect(g.battles).toHaveLength(0);
  });

  it('an exposed band is attacked, and the player must answer first', () => {
    const { g, b, c } = standoff(8);
    b.exposure = 100;
    moveAndFight(g);
    expect(g.pendingAttacks).toHaveLength(1);
    expect(g.pendingAttacks[0].attackerIds).toContain(c.id);
    expect(blocked(g, { type: 'agitate' })).toMatch(/attack/);
    const turn = g.turn;
    endTurn(g);
    expect(g.turn).toBe(turn); // the week waits for the answer
    expect(forecastStand(g, g.pendingAttacks[0])).not.toBeNull();
  });

  it('exposed bands cannot ambush', () => {
    const { g, b, c } = standoff(9);
    expect(blocked(g, { type: 'ambush', targetId: c.id })).toBeNull();
    b.exposure = 100;
    expect(blocked(g, { type: 'ambush', targetId: c.id })).toMatch(/exposed/);
  });

  it('a strong garrison sallies out against an exposed band camped outside', () => {
    const g = newGame(10, {}, 10);
    const b = band(g)!;
    b.exposure = 100;
    b.soldiers = 20;
    const gar = divisionsAt(g, 10, 'settlement', 'crown')[0];
    gar.soldiers = 500;
    moveAndFight(g);
    const pa = g.pendingAttacks[0];
    expect(pa.sally).toBe(true);
    expect(gar.location).toBe('outskirts');
  });

  it('a stronger rearguard makes a retreat safer', () => {
    const { g, b } = standoff(11, 300, 600);
    b.exposure = 100;
    moveAndFight(g);
    const pa = g.pendingAttacks[0];
    expect(retreatOdds(g, pa, 150)).toBeLessThan(retreatOdds(g, pa, 0));
  });

  it('a retreat needs a minimum rearguard, and veterans and Escape Routes slip away more often', () => {
    const { g, b } = standoff(12, 300, 600);
    b.exposure = 100;
    moveAndFight(g);
    const pa = g.pendingAttacks[0];
    expect(retreatOdds(g, pa, 0)).toBe(retreatOdds(g, pa, minRearguard(b)));
    b.xp = 0;
    const green = retreatOdds(g, pa, 60);
    b.xp = 1000;
    const veteran = retreatOdds(g, pa, 60);
    expect(veteran).toBeLessThan(green);
    g.upgrades.escape = 2;
    expect(retreatOdds(g, pa, 60)).toBeLessThan(veteran);
  });

  it('fighting or retreating keeps the population ledger, and a retreat moves the band', () => {
    let moved = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { g, b } = standoff(100 + seed, 200, 500);
      b.exposure = 100;
      moveAndFight(g);
      const total = people(g);
      const from = b.provinceId;
      const r = resolveAttack(g, g.pendingAttacks[0].id, seed % 3 === 0 ? { type: 'fight' } : { type: 'retreat', rearguard: 40 });
      expect(r.ok).toBe(true);
      expect(people(g)).toBe(total);
      expect(g.pendingAttacks).toHaveLength(0);
      expect(g.divisions.some((d) => d.name.endsWith('Rearguard'))).toBe(false);
      if (g.status === 'playing' && b.provinceId !== from) moved++;
    }
    expect(moved).toBeGreaterThan(5);
  });
});

describe('experience in battle reports', () => {
  it('records XP for both sides, the losers included', () => {
    const mk = (id: number, soldiers: number, xp: number): Division => ({
      id, name: `D${id}`, side: id === 1 ? 'rebel' : 'crown', command: 'state', kind: 'stateDivision', stateId: 1, homeProvinceId: 0, provinceId: 0,
      location: 'outskirts', soldiers, wounded: 0, xp, morale: 70, targetStrength: soldiers, task: { type: 'home' },
    });
    const r = fight([mk(1, 200, 100)], [mk(2, 1200, 300)], { terrain: 'plains', walls: 0, ambush: false, attackerName: 'A', defenderName: 'D' }, seededRng(4));
    for (const s of [r.attacker, r.defender]) for (const d of s.divisions) expect(d.xpAfter).toBeGreaterThan(d.xpBefore);
  });
});

describe('save migration to version 3', () => {
  it('places every unit and resets attacks', () => {
    const g = newGame(10, {}, 12);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const old = structuredClone(g) as any;
    old.version = 2;
    for (const d of old.divisions) {
      delete d.location;
      delete d.exposure;
    }
    delete old.pendingAttacks;
    delete old.nextAttackId;
    old.intel.sightings[old.rebellion.bandId] = { provinceId: 10, age: 0 };
    const m = migrate(old)!;
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.divisions.every((d) => d.location === 'settlement' || d.location === 'outskirts')).toBe(true);
    expect(m.divisions.filter((d) => d.side === 'crown').every((d) => d.location === 'settlement')).toBe(true);
    expect(band(m)!.location).toBe('outskirts');
    expect(isExposed(band(m)!)).toBe(true);
    expect(m.pendingAttacks).toEqual([]);
    endTurn(m);
  });
});

describe('ambush goals', () => {
  const coinInWorld = (g: GameState) => g.rebellion.coin + g.kingdom.treasury + g.states.reduce((a, s) => a + s.treasury, 0);
  /** Run ambushes over seeds until one is sprung. */
  function sprung(goal: 'kill' | 'plunder' | 'burn') {
    for (let seed = 1; seed < 200; seed++) {
      const { g, b, c } = standoff(500 + seed, 150, 600);
      c.task = { type: 'hunt', bandId: b.id, targetProvinceId: b.provinceId, searchTurns: 0 };
      const before = coinInWorld(g);
      const people0 = people(g);
      const r = perform(g, { type: 'ambush', targetId: c.id, goal });
      const rep = g.battles.find((x) => x.id === r.battleId)!;
      if (rep.ambushResult?.sprung) return { g, c, rep, before, people0 };
    }
    throw new Error('never sprung');
  }

  it('a sprung ambush is a short strike the band gets away from', () => {
    let ok = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const mk = (id: number, soldiers: number, xp: number): Division => ({
        id, name: `D${id}`, side: 'crown', command: 'state', kind: 'stateDivision', stateId: 1, homeProvinceId: 0, provinceId: 0,
        location: 'outskirts', soldiers, wounded: 0, xp, morale: 70, targetStrength: soldiers, task: { type: 'home' },
      });
      const r = fight([mk(1, 150, 100)], [mk(2, 900, 250)], { terrain: 'forest', walls: 0, ambush: true, hitAndRun: true, maxRounds: 2, attackerName: 'A', defenderName: 'D' }, seededRng(seed));
      if (r.outcome === 'ambush_success' || r.outcome === 'victory' || r.outcome === 'decisive_victory') ok++;
      expect(r.rounds.length).toBeLessThanOrEqual(3);
    }
    // A band a sixth the size of the column should usually get its strike in and away.
    expect(ok).toBeGreaterThan(60);
  });

  it('plunder moves coin from the column\'s paymaster to the rebels', () => {
    const { g, rep, before, people0 } = sprung('plunder');
    expect(rep.ambushResult!.coin).toBeGreaterThan(0);
    expect(coinInWorld(g)).toBeCloseTo(before, 5);
    expect(people(g)).toBe(people0);
  });

  it('burning supplies costs the paymaster and turns the column back', () => {
    const { g, c, rep, before } = sprung('burn');
    expect(rep.ambushResult!.burned).toBeGreaterThan(0);
    expect(coinInWorld(g)).toBeCloseTo(before - rep.ambushResult!.burned!, 5);
    if (g.divisions.includes(c)) expect(c.task.type).toBe('return');
  });

  it('a bigger band is spotted more often', () => {
    const { g, b, c } = standoff(600, 50, 400);
    const small = ambushSpotChance(g, b, c);
    b.soldiers = 500;
    expect(ambushSpotChance(g, b, c)).toBeGreaterThan(small);
  });

  it('veterans and Ambush Doctrine make ambushes harder to spot and hit more of the column', () => {
    const { g, b, c } = standoff(601, 120, 400);
    b.xp = 0;
    const greenSpot = ambushSpotChance(g, b, c);
    const greenReach = ambushReach(g, b);
    b.xp = 1000;
    expect(ambushSpotChance(g, b, c)).toBeLessThan(greenSpot);
    expect(ambushReach(g, b)).toBeGreaterThan(greenReach);
    const vetReach = ambushReach(g, b);
    g.upgrades.ambush = 2;
    expect(ambushReach(g, b)).toBeGreaterThan(vetReach);
  });

  it('a column that was ambushed stays wary', () => {
    const { g, b, c } = standoff(602, 120, 400);
    const calm = ambushSpotChance(g, b, c);
    c.wary = 3;
    expect(ambushSpotChance(g, b, c)).toBeGreaterThan(calm);
  });
});

describe('visibility', () => {
  it('an old sighting in another province does not count as noticed here', () => {
    const g = newGame(10, {}, 13);
    const b = band(g)!;
    g.intel.sightings[b.id] = { provinceId: neighborsOf(10)[0], age: 1 };
    expect(exposureStatus(g, b).label).toBe('Hidden');
    g.intel.sightings[b.id] = { provinceId: 10, age: 1 };
    expect(exposureStatus(g, b).label).toBe('Noticed');
  });
});

describe('risings', () => {
  /** A band of `men` hidden inside a Crown town held by one garrison of `crown`, with the given sympathy. */
  function rising(men: number, crown: number, sym: number): GameState {
    const g = newGame(10, {}, 5);
    const b = band(g)!;
    const p = g.provinces[b.provinceId];
    p.controller = 'crown';
    p.sympathy = sym;
    b.location = 'settlement';
    b.soldiers = men;
    b.exposure = 0;
    divisionsAt(g, p.id, 'settlement', 'crown').forEach((d, i) => (d.soldiers = i ? 0 : crown));
    return g;
  }

  it('an even rising is favoured but never certain, and a betrayed one is usually lost', () => {
    const f = forecastAction(rising(76, 76, 40), { type: 'attack' })!;
    expect(f.battle.win).toBeGreaterThan(0.5);
    expect(f.battle.win).toBeLessThan(0.9);
    expect(f.spotChance).toBeGreaterThan(0);
    expect(f.open!.win).toBeLessThan(0.3);
  });

  it('twice your numbers is a long shot, a friendly town helps and is less likely to betray you', () => {
    expect(forecastAction(rising(64, 128, 40), { type: 'attack' })!.battle.win).toBeLessThan(0.25);
    const loyal = forecastAction(rising(64, 76, 10), { type: 'attack' })!;
    const friendly = forecastAction(rising(64, 76, 80), { type: 'attack' })!;
    expect(friendly.battle.win).toBeGreaterThan(loyal.battle.win);
    expect(friendly.spotChance).toBeLessThan(loyal.spotChance);
  });

  it('a rising keeps the population ledger, betrayed or not', () => {
    for (let seed = 0; seed < 20; seed++) {
      const g = rising(70, 76, 40);
      g.rngState = seed * 7919;
      const before = people(g);
      const r = perform(g, { type: 'attack' });
      expect(r.ok).toBe(true);
      expect(people(g)).toBe(before);
    }
  });
});

describe('holding out', () => {
  /** A band of `men` inside a Crown town whose garrison has just been routed into its stronghold. */
  function besieged(men = 80, crown = 60): { g: GameState; b: Division; gar: Division } {
    const g = newGame(10, {}, 21);
    const b = band(g)!;
    const p = g.provinces[b.provinceId];
    p.controller = 'crown';
    b.location = 'settlement';
    b.soldiers = men;
    const gars = divisionsAt(g, p.id, 'settlement', 'crown');
    gars.forEach((d, i) => (d.soldiers = i ? 0 : crown));
    return { g, b, gar: gars[0] };
  }

  it('a garrison routed by a rising holds out instead of fleeing, and the town is not taken', () => {
    let seen = 0;
    for (let seed = 0; seed < 40 && !seen; seed++) {
      const { g, b, gar } = besieged(150, 60);
      g.rngState = seed * 104729;
      const before = people(g);
      perform(g, { type: 'attack' });
      expect(people(g)).toBe(before);
      if (gar.fortified === undefined) continue;
      seen++;
      expect(gar.provinceId).toBe(b.provinceId);
      expect(gar.location).toBe('settlement');
      expect(g.provinces[b.provinceId].controller).toBe('crown');
      g.rebellion.actionsLeft = 1;
      b.exposure = 0;
      expect(blocked(g, { type: 'ambush', targetId: gar.id })).toMatch(/storm/);
      expect(blocked(g, { type: 'attack', targetId: gar.id })).toMatch(/storm/);
      const plan = battlePlan(g, b, { type: 'attack' })!;
      expect(plan.defenders.map((d) => d.id)).toEqual([gar.id]);
      expect(plan.opt.walls).toBeGreaterThanOrEqual(1);
    }
    expect(seen).toBe(1);
  });

  it('each week some of the holdouts die or come over, keeping the ledger; they come out once the enemy leaves', () => {
    const { g, b, gar } = besieged(80, 60);
    gar.fortified = 0;
    const before = people(g);
    const men = b.soldiers;
    holdOut(g);
    expect(gar.soldiers).toBeLessThan(60);
    expect(b.soldiers).toBeGreaterThan(men);
    expect(gar.fortified).toBe(1);
    expect(people(g)).toBe(before);
    b.location = 'outskirts';
    holdOut(g);
    expect(gar.fortified).toBeUndefined();
  });

  it('a handful holding out gives up', () => {
    const { g, gar } = besieged(80, 6);
    gar.fortified = 2;
    const before = people(g);
    holdOut(g);
    expect(gar.soldiers).toBe(0);
    expect(people(g)).toBe(before);
  });

  it('an assault from outside still drives the garrison out, walls or not', () => {
    for (let seed = 0; seed < 10; seed++) {
      const { g, b, gar } = besieged(400, 30);
      b.location = 'outskirts';
      g.rngState = seed * 7;
      perform(g, { type: 'attack' });
      expect(gar.fortified).toBeUndefined();
    }
  });

  it('burning the stores of a unit at home keeps it home but stops it refilling', () => {
    const { g, b, gar } = besieged(80, 200);
    b.exposure = 0;
    for (let seed = 0; seed < 30; seed++) {
      const h = structuredClone(g);
      h.rngState = seed * 31;
      const t = h.divisions.find((d) => d.id === gar.id)!;
      const r = perform(h, { type: 'ambush', targetId: t.id, goal: 'burn' });
      if (!r.ok || !h.battles.at(-1)!.ambushResult?.sprung) continue;
      expect(t.task.type).toBe('home');
      expect(t.provinceId).toBe(b.provinceId);
      if (h.battles.at(-1)!.ambushResult!.burned) {
        expect(t.unsupplied).toBeGreaterThan(0);
        return;
      }
    }
    throw new Error('no sprung burn ambush in 30 tries');
  });
});

describe('raids on a settlement', () => {
  function raid(inside: boolean, men: number, crown: number): GameState {
    const g = newGame(10, {}, 5);
    const b = band(g)!;
    const p = g.provinces[b.provinceId];
    p.controller = 'crown';
    p.sympathy = 40;
    b.location = inside ? 'settlement' : 'outskirts';
    b.soldiers = men;
    b.exposure = 0;
    divisionsAt(g, p.id, 'settlement', 'crown').forEach((d, i) => (d.soldiers = i ? 0 : crown));
    divisionsAt(g, p.id, 'outskirts', 'crown').forEach((d) => (d.soldiers = 0));
    return g;
  }

  it('from outside the watch holds the gates; from inside it is a fair gamble', () => {
    const out = forecastAction(raid(false, 59, 76), { type: 'raidSettlement' })!.battle;
    const inn = forecastAction(raid(true, 59, 76), { type: 'raidSettlement' })!.battle;
    expect(out.win).toBeLessThan(0.3);
    expect(inn.win).toBeGreaterThan(out.win);
    expect(inn.win).toBeLessThan(0.8);
  });

  it('beaten defenders stay in their town, and no one is run down', () => {
    for (let seed = 0; seed < 20; seed++) {
      const g = raid(false, 200, 40);
      g.rngState = seed * 977;
      const gar = divisionsAt(g, band(g)!.provinceId, 'settlement', 'crown').find((d) => d.soldiers > 0)!;
      const before = people(g);
      perform(g, { type: 'raidSettlement' });
      expect(people(g)).toBe(before);
      expect(gar.provinceId).toBe(band(g)!.provinceId);
      expect(g.battles.at(-1)!.defender.captured).toBe(0);
    }
  });
});

describe('healing', () => {
  it('a lone wounded man is returned by Rest, as the division screen promises', () => {
    const g = newGame(10, {}, 31);
    const b = band(g)!;
    b.wounded = 1;
    const promised = divisionOutlook(g, b).restHeals;
    expect(promised).toBe(1);
    const men = b.soldiers;
    perform(g, { type: 'rest' });
    expect(b.wounded).toBe(0);
    expect(b.soldiers).toBe(men + promised);
  });

  it('a handful of wounded heal over the weeks instead of staying wounded forever', () => {
    for (const n of [1, 2, 3]) {
      const g = newGame(10, {}, 32);
      const b = band(g)!;
      b.wounded = n;
      const before = people(g);
      for (let i = 0; i < 4; i++) recover(g);
      expect(b.wounded).toBe(0);
      expect(people(g)).toBe(before);
    }
  });
});

describe('hunt warnings', () => {
  /** A hidden band with one Crown army hunting it: already in its province (`here`), or two provinces away. */
  function hunted(here: boolean, upgrades: Record<string, number> = {}) {
    const g = newGame(10, upgrades, 41);
    const b = band(g)!;
    b.exposure = 0;
    g.kingdom.alert = 80;
    const far = neighborsOf(neighborsOf(b.provinceId).find((n) => neighborsOf(n).some((m) => m !== b.provinceId && !neighborsOf(b.provinceId).includes(m)))!).find((m) => m !== b.provinceId && !neighborsOf(b.provinceId).includes(m))!;
    const h = g.divisions.find((d) => d.side === 'crown' && d.kind === 'stateDivision')!;
    h.provinceId = here ? b.provinceId : far;
    h.location = 'outskirts';
    h.task = { type: 'hunt', bandId: b.id, targetProvinceId: b.provinceId, searchTurns: 0 };
    g.intel.sightings[b.id] = { provinceId: b.provinceId, age: 0 };
    return { g, b, h };
  }

  it('a band with hunters searching its province is Hunted, even at 0 exposure', () => {
    const { g, b } = hunted(true);
    expect(exposureStatus(g, b).label).toBe('Hunted');
    expect(huntThreat(g, b).searching.length).toBe(1);
  });

  it('warnings improve with the Scouts perk and Ears Everywhere', () => {
    const base = hunted(false);
    expect(intelLevel(base.g)).toBe(0);
    expect(huntThreat(base.g, base.b).coming).toEqual([]);
    const one = hunted(false, { informers: 1 });
    expect(huntThreat(one.g, one.b).coming[0].eta).toBe(2);
    expect(huntThreat(one.g, one.b).find).toBeUndefined();
    const two = hunted(true, { informers: 2 });
    const f = huntThreat(two.g, two.b).find!;
    expect(f.low).toBeLessThan(f.stay);
    two.g.rebellion.perks.push('scouts');
    expect(intelLevel(two.g)).toBe(3);
    expect(huntThreat(two.g, two.b).trail!.max).toBeGreaterThan(0);
  });

  it('an attack says how the Crown found you', () => {
    for (let seed = 0; seed < 40; seed++) {
      const { g } = hunted(true);
      g.rngState = seed * 613;
      moveAndFight(g);
      const pa = g.pendingAttacks[0];
      if (!pa) continue;
      expect(pa.reason).toBe('search');
      return;
    }
    throw new Error('the hunters never found the band');
  });
});

describe('ambush estimate', () => {
  it('the overall estimate weighs the chance of being spotted', () => {
    const { g, b, c } = standoff(700, 83, 1423);
    c.wary = 3;
    const f = forecastAction(g, { type: 'ambush', targetId: c.id, goal: 'plunder' })!;
    expect(f.spotChance).toBeGreaterThan(0.2);
    const o = f.overall!;
    expect(o.win).toBeCloseTo(f.battle.win * (1 - f.spotChance) + f.open!.win * f.spotChance, 6);
    expect(o.win).toBeLessThan(f.battle.win);
    expect(o.win).toBeGreaterThanOrEqual(f.open!.win);
    expect(o.loss).toBeGreaterThan(0.2);
    expect(o.attackerLoss).toBeGreaterThan(f.battle.attackerLoss);
    expect(b.soldiers).toBe(83);
  });
});

describe('escaping the next army after a victory', () => {
  /** The band has just beaten a small column; a big one is in the same place. */
  function afterWin(seed: number) {
    const { g, b, c } = standoff(seed, 200, 800);
    const small = g.divisions.find((d) => d.kind === 'stateDivision' && d.id !== c.id)!;
    small.soldiers = 10;
    small.provinceId = b.provinceId;
    small.location = 'outskirts';
    engage(g, [b], [small], b.provinceId);
    return { g, b, c };
  }

  it('a victory earns one chance, an attack without one does not', () => {
    const { g, b } = afterWin(900);
    expect(b.freshWin).toBe(2);
    moveAndFight(g);
    expect(g.pendingAttacks[0].escape).toBe('open');
    expect(b.freshWin).toBeUndefined();

    const plain = standoff(901, 200, 800);
    plain.b.exposure = 100;
    moveAndFight(plain.g);
    const pa = plain.g.pendingAttacks[0];
    expect(pa.escape).toBeUndefined();
    expect(resolveAttack(plain.g, pa.id, { type: 'escape' }).ok).toBe(false);
    expect(plain.g.pendingAttacks).toHaveLength(1);
  });

  it('the chance lapses after two weeks', () => {
    const { g, b, c } = afterWin(902);
    g.divisions = [b];
    void c;
    endTurn(g);
    expect(b.freshWin).toBe(1);
    endTurn(g);
    expect(b.freshWin).toBeUndefined();
  });

  it('a defeat takes the chance away', () => {
    const { g, b, c } = afterWin(903);
    c.soldiers = 5000;
    engage(g, [c], [b], b.provinceId);
    expect(b.freshWin).toBeUndefined();
  });

  it('success moves the whole band and loses the Crown; failure leaves the usual choice', () => {
    let got = 0;
    let failed = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { g, b } = afterWin(1000 + seed);
      moveAndFight(g);
      const pa = g.pendingAttacks[0];
      const total = people(g);
      const men = b.soldiers;
      const from = b.provinceId;
      expect(resolveAttack(g, pa.id, { type: 'escape' }).ok).toBe(true);
      expect(people(g)).toBe(total);
      expect(b.soldiers).toBe(men);
      if (g.pendingAttacks.length) {
        failed++;
        expect(b.provinceId).toBe(from);
        expect(pa.escape).toBe('failed');
        expect(resolveAttack(g, pa.id, { type: 'escape' }).ok).toBe(false);
        expect(resolveAttack(g, pa.id, { type: 'retreat', rearguard: 40 }).ok).toBe(true);
        expect(g.pendingAttacks).toHaveLength(0);
      } else {
        got++;
        expect(b.provinceId).not.toBe(from);
        expect(isExposed(b)).toBe(false);
        expect(g.intel.sightings[b.id]).toBeUndefined();
      }
    }
    expect(got).toBeGreaterThan(5);
    expect(failed).toBeGreaterThan(5);
  });
});
