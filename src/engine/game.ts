import { crownTurn, recover } from './ai';
import { B } from './balance';
import { recoverProsperity, runEconomy } from './economy';
import type { GameState, UpgradeLevels } from './types';
import { addAlert, band, log, rngOf, takePop } from './util';
import { createWorld } from './world/generate';
import { REBEL_BAND_NAMES, REBEL_LEADERS } from './world/names';
import { cleanup, endRun } from './war';

export const SAVE_VERSION = 1;

/** Start a new rebellion in the chosen province. */
export function newGame(startProvinceId: number, upgrades: UpgradeLevels, seed: number): GameState {
  const w = createWorld();
  const g: GameState = {
    version: SAVE_VERSION,
    rngState: seed | 0,
    turn: 1,
    status: 'playing',
    endReason: null,
    kingdom: w.kingdom,
    states: w.states,
    provinces: w.provinces,
    divisions: w.divisions,
    nextDivisionId: w.nextDivisionId,
    nextBattleId: 1,
    rebellion: {
      leader: '',
      coin: 60 + 60 * (upgrades.coffers ?? 0),
      renown: 0,
      bandId: -1,
      actionsPerTurn: 1 + (upgrades.secondAction ?? 0),
      actionsLeft: 1 + (upgrades.secondAction ?? 0),
      stance: 'none',
      loudThisTurn: false,
      stats: { turnsSurvived: 0, battlesFought: 0, battlesWon: 0, enemiesKilled: 0, provincesTaken: 0, maxProvinces: 0, recruited: 0, maxSoldiers: 0 },
    },
    intel: { knownProvinceId: null, knownAge: 0 },
    battles: [],
    log: [],
    upgrades: { ...upgrades },
    dead: 0,
  };
  const rng = rngOf(g);
  g.rebellion.leader = rng.pick(REBEL_LEADERS);
  const p = g.provinces[startProvinceId];
  const men = takePop(p, 35 + 15 * (upgrades.veterans ?? 0));
  const id = g.nextDivisionId++;
  g.divisions.push({
    id,
    name: `The ${rng.pick(REBEL_BAND_NAMES)}`,
    side: 'rebel',
    command: 'rebel',
    kind: 'rebelBand',
    stateId: null,
    homeProvinceId: startProvinceId,
    provinceId: startProvinceId,
    soldiers: men,
    wounded: 0,
    xp: 40 + 60 * (upgrades.startXp ?? 0),
    morale: 70,
    targetStrength: men,
    task: { type: 'home' },
  });
  g.rebellion.bandId = id;
  g.rebellion.stats.maxSoldiers = men;
  p.sympathy = Math.min(100, p.sympathy + 10);
  log(g, `${g.rebellion.leader} raises the banner of independence in ${p.name} with ${men} followers.`, 'good');
  return g;
}

/** Advance one week: the Crown moves, money changes hands, wounds heal. */
export function endTurn(g: GameState): void {
  if (g.status !== 'playing') return;
  crownTurn(g);
  if (g.status === 'playing') {
    runEconomy(g);
    recover(g);
    recoverProsperity(g);
    cleanup(g);
    if (!g.rebellion.loudThisTurn) addAlert(g, -B.alertDecay);
  }
  const r = g.rebellion;
  r.stats.turnsSurvived = g.turn;
  const b = band(g);
  const rebels = g.divisions.filter((d) => d.side === 'rebel').reduce((a, d) => a + d.soldiers, 0);
  r.stats.maxSoldiers = Math.max(r.stats.maxSoldiers, rebels);
  r.stats.maxProvinces = Math.max(r.stats.maxProvinces, g.provinces.filter((p) => p.controller === 'rebel').length);

  if (g.status === 'playing' && g.provinces[g.kingdom.capitalProvinceId].controller === 'rebel') {
    g.status = 'victory';
    g.endReason = `${g.provinces[g.kingdom.capitalProvinceId].settlement.name} has fallen. ${g.kingdom.king} has fled. The rebellion is victorious!`;
    log(g, g.endReason, 'good');
  }
  if (g.status === 'playing' && b && b.soldiers + b.wounded <= 0 && rebels <= 0 && r.coin < 3) {
    // A leader with no men and no money cannot hide for long.
    if (rngOf(g).chance(0.25)) endRun(g, `${r.leader}, penniless and alone, was betrayed to the Crown.`);
  }

  g.turn++;
  r.actionsLeft = r.actionsPerTurn;
  r.stance = 'none';
  r.loudThisTurn = false;
}
