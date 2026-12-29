import { describe, expect, it } from 'vitest';
import { endTurn, migrate, newGame, SAVE_VERSION } from '../src/engine/game';
import { checkLevelUp, choosePerk, PERKS, renownForLevel } from '../src/engine/perks';
import { blocked, perform } from '../src/engine/rebellion';
import { renownLevel } from '../src/engine/recruitment';
import { summarizeEconomy } from '../src/engine/economy';
import { activeBand, band, neighborsOf, rebelBands } from '../src/engine/util';

describe('perks', () => {
  it('level thresholds match renownLevel', () => {
    for (let l = 0; l < 6; l++) {
      expect(renownLevel(renownForLevel(l))).toBe(l);
      expect(renownLevel(renownForLevel(l + 1) - 1)).toBe(l);
    }
  });

  it('a level-up offers 3 distinct perks and blocks actions until one is chosen', () => {
    const g = newGame(10, {}, 3);
    g.rebellion.renown = renownForLevel(1);
    checkLevelUp(g);
    const c = g.rebellion.perkChoices!;
    expect(c).toHaveLength(3);
    expect(new Set(c).size).toBe(3);
    expect(blocked(g, { type: 'agitate' })).toMatch(/perk/);
    expect(choosePerk(g, 'not-offered')).toBe(false);
    expect(choosePerk(g, c[1])).toBe(true);
    expect(g.rebellion.perks).toEqual([c[1]]);
    expect(g.rebellion.level).toBe(1);
    expect(blocked(g, { type: 'agitate' })).toBeNull();
  });

  it('several levels gained at once are offered one after another; owned perks are not offered again', () => {
    const g = newGame(10, {}, 4);
    g.rebellion.renown = renownForLevel(3);
    checkLevelUp(g);
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const c = g.rebellion.perkChoices!;
      for (const id of c) expect(g.rebellion.perks).not.toContain(id);
      choosePerk(g, c[0]);
      seen.add(c[0]);
    }
    expect(g.rebellion.level).toBe(3);
    expect(g.rebellion.perkChoices).toBeNull();
    expect(seen.size).toBe(3);
  });

  it('with every perk owned, a level gives coin instead', () => {
    const g = newGame(10, {}, 5);
    g.rebellion.perks = PERKS.map((p) => p.id);
    g.rebellion.renown = renownForLevel(1);
    const coin = g.rebellion.coin;
    checkLevelUp(g);
    expect(g.rebellion.perkChoices).toBeNull();
    expect(g.rebellion.coin).toBeGreaterThan(coin);
  });

  it('Quartermaster cuts rebel wages', () => {
    const g = newGame(10, {}, 6);
    const before = summarizeEconomy(g).rebelUpkeep;
    g.rebellion.perks.push('quartermaster');
    expect(summarizeEconomy(g).rebelUpkeep).toBeCloseTo(before * 0.85);
  });

  it('Forced March: one free move per week', () => {
    const g = newGame(10, {}, 7);
    g.rebellion.perks.push('forcedMarch');
    const to = neighborsOf(band(g)!.provinceId)[0];
    perform(g, { type: 'move', to });
    expect(g.rebellion.actionsLeft).toBe(1);
    perform(g, { type: 'move', to: neighborsOf(to)[0] });
    expect(g.rebellion.actionsLeft).toBe(0);
    endTurn(g);
    expect(g.rebellion.freeMoveUsed).toBe(false);
  });

  it('Firebrand spreads agitation to neighbours', () => {
    const run = (perk: boolean) => {
      const g = newGame(10, {}, 8);
      if (perk) g.rebellion.perks.push('firebrand');
      const n = neighborsOf(10)[0];
      const before = g.provinces[n].sympathy;
      perform(g, { type: 'agitate' });
      return g.provinces[n].sympathy - before;
    };
    expect(run(true)).toBeGreaterThan(run(false) * 2);
  });

  it('Hidden Network: split a band, command it separately, merge it back', () => {
    const g = newGame(10, {}, 9);
    const leader = band(g)!;
    expect(blocked(g, { type: 'split', count: 15 })).toMatch(/Hidden Network/);
    g.rebellion.perks.push('hiddenNetwork');
    const men = leader.soldiers;
    expect(perform(g, { type: 'split', count: 15 }).ok).toBe(true);
    const second = activeBand(g)!;
    expect(second.id).not.toBe(leader.id);
    expect(second.soldiers).toBe(15);
    expect(leader.soldiers).toBe(men - 15);
    expect(second.xp).toBe(leader.xp);
    // The new band moves on its own; the leader stays.
    const to = neighborsOf(leader.provinceId)[0];
    perform(g, { type: 'move', to });
    expect(second.provinceId).toBe(to);
    expect(leader.provinceId).toBe(10);
    // The leader's band cannot be absorbed, but can absorb others.
    perform(g, { type: 'command', bandId: leader.id });
    second.provinceId = leader.provinceId;
    expect(perform(g, { type: 'absorb', divisionId: second.id }).ok).toBe(true);
    expect(leader.soldiers).toBe(men);
    expect(rebelBands(g)).toHaveLength(1);
  });

  it('the Crown hunts each band it has spotted', () => {
    const g = newGame(10, {}, 10);
    g.rebellion.perks.push('hiddenNetwork');
    perform(g, { type: 'split', count: 15 });
    const second = activeBand(g)!;
    g.kingdom.alert = 50;
    second.exposure = 100; // exposed: the Crown knows where it is
    endTurn(g);
    const hunters = g.divisions.filter((d) => d.task.type === 'hunt' && d.task.bandId === second.id);
    expect(hunters.length).toBeGreaterThan(0);
  });
});

describe('save migration', () => {
  it('upgrades a version 1 save', () => {
    const g = newGame(10, {}, 11);
    // Recreate the old shape.
    const old = structuredClone(g) as any;
    old.version = 1;
    old.rebellion.stance = 'hidden';
    old.rebellion.loudThisTurn = false;
    for (const k of ['activeBandId', 'level', 'perks', 'perkChoices', 'freeMoveUsed']) delete old.rebellion[k];
    old.intel = { knownProvinceId: 10, knownAge: 1 };
    old.rebellion.renown = 200;
    const m = migrate(old)!;
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.rebellion.activeBandId).toBe(m.rebellion.bandId);
    expect(m.rebellion.level).toBe(2);
    expect(m.intel.sightings[m.rebellion.bandId]).toEqual({ provinceId: 10, age: 1 });
    expect(band(m)!.stance).toBe('hidden');
    endTurn(m); // still playable
  });
  it('upgrades a version 4 save (attacks without a reason)', () => {
    const old = structuredClone(newGame(10, {}, 13)) as any;
    old.version = 4;
    const m = migrate(old)!;
    expect(m.version).toBe(SAVE_VERSION);
    endTurn(m);
  });
  it('upgrades a version 5 save (no escape after a victory yet)', () => {
    const old = structuredClone(newGame(10, {}, 14)) as any;
    old.version = 5;
    const m = migrate(old)!;
    expect(m.version).toBe(SAVE_VERSION);
    expect(band(m)!.freshWin).toBeUndefined();
    endTurn(m);
  });
  it('upgrades a version 3 save (no unit holding out yet)', () => {
    const old = structuredClone(newGame(10, {}, 12)) as any;
    old.version = 3;
    const m = migrate(old)!;
    expect(m.version).toBe(SAVE_VERSION);
    expect(m.divisions.every((d) => d.fortified === undefined && !d.unsupplied)).toBe(true);
    endTurn(m);
  });
  it('rejects finished or broken saves', () => {
    expect(migrate(null)).toBeNull();
    expect(migrate({ status: 'defeat', version: 2 })).toBeNull();
  });
});
