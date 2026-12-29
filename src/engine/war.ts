import { B } from './balance';
import { fight, isWin, MIRROR, OUTCOME_LABEL, type BattleOptions } from './battle';
import { addSoldiers, MAX_XP, tierOf } from './experience';
import { renownLevel } from './recruitment';
import type { BattleReport, Division, GameState } from './types';
import { addAlert, band, clamp, divisionsAt, divisionsIn, hasPerk, log, neighborsOf, rngOf, strongholdOf, the, The } from './util';

export function rebelPowerBonus(g: GameState): number {
  return 1 + 0.05 * (g.upgrades.tactician ?? 0) + 0.03 * renownLevel(g.rebellion.renown);
}

function sideName(divs: Division[]): string {
  if (divs.length === 1) return divs[0].name;
  if (divs[0].side === 'rebel') return 'the Rebels';
  return `${divs[0].name} and allies`;
}

export interface EngageOptions {
  ambush?: boolean;
  siege?: boolean;
  /** Rebels attacking a settlement: winning takes the province. */
  capture?: boolean;
  /** Raid skirmish: smaller, fewer rounds. */
  maxRounds?: number;
  /** Ambush strike that ends after maxRounds with the attackers slipping away (see BattleOptions). */
  hitAndRun?: boolean;
  reach?: number;
  killShare?: number;
  /** Rebels rising inside a Crown settlement: a milder surprise, the garrison knows the streets, the townsfolk take sides. */
  rising?: boolean;
  /** A raid: the raiders grab what they can and go; beaten defenders stay where they are. */
  raid?: boolean;
  /** Defenders fight on ground they know (their own streets) even without a rising. */
  homeGround?: boolean;
  /** Storming a stronghold: these walls instead of the settlement's. */
  walls?: number;
  title?: string;
}

/** The battle options for a fight in the world: terrain, walls, ambush and every bonus. Used by engage() and forecasts. */
export function battleOptions(g: GameState, attackers: Division[], defenders: Division[], provinceId: number, opt: EngageOptions = {}): BattleOptions {
  const p = g.provinces[provinceId];
  const attackerSide = attackers[0].side;
  const rebelBonus = rebelPowerBonus(g);
  const stubborn = attackerSide === 'crown' && hasPerk(g, 'stubborn') ? 1.1 : 1;
  // Townsfolk side with whoever they favour: they bar doors, show the way, or raise the alarm.
  const town = opt.rising ? (B.risingTown * (p.sympathy - 50)) / 50 : 0;
  const rising = opt.rising
    ? { ambushPower: B.risingPower * (1 + 0.15 * (g.upgrades.ambush ?? 0)), shock: B.risingShock, panic: B.risingPanic, reply: B.risingReply, homeGround: B.risingHome, fortune: B.risingFortune }
    : {};
  return {
    terrain: p.terrain,
    walls: opt.walls ?? (opt.siege ? p.settlement.walls : 0),
    ambush: !!opt.ambush,
    ambushPower: attackerSide === 'rebel' ? 2.4 * (1 + 0.15 * (g.upgrades.ambush ?? 0)) : 2,
    attackerBonus: (attackerSide === 'rebel' ? rebelBonus : 1) * (1 + town),
    defenderBonus: (attackerSide === 'rebel' ? 1 : rebelBonus * stubborn) * (1 - town),
    maxRounds: opt.maxRounds,
    hitAndRun: opt.hitAndRun,
    reach: opt.reach,
    killShare: opt.killShare,
    ...rising,
    ...(opt.homeGround ? { homeGround: B.risingHome } : {}),
    ...(opt.raid ? { fortune: B.risingFortune } : {}),
    attackerName: sideName(attackers),
    defenderName: sideName(defenders),
  };
}

/** Fight a battle inside the game world and apply every consequence. */
export function engage(g: GameState, attackers: Division[], defenders: Division[], provinceId: number, opt: EngageOptions = {}): BattleReport {
  const rng = rngOf(g);
  const p = g.provinces[provinceId];
  const attackerSide = attackers[0].side;
  const leaderBand = band(g);
  const bandInvolved = !!leaderBand && [...attackers, ...defenders].some((d) => d.id === leaderBand.id);
  const rebelSide = attackerSide === 'rebel' ? attackers : defenders;
  const xpBefore = new Map(rebelSide.map((d) => [d.id, d.xp]));

  const res = fight(attackers, defenders, battleOptions(g, attackers, defenders, provinceId, opt), rng);
  // Drillmasters: rebels learn more from every fight.
  if (hasPerk(g, 'drillmasters')) for (const d of rebelSide) d.xp = Math.min(MAX_XP, d.xp + Math.max(0, d.xp - (xpBefore.get(d.id) ?? d.xp)) * 0.25);
  for (const side of [res.attacker, res.defender])
    for (const r of side.divisions) {
      const d = [...attackers, ...defenders].find((x) => x.id === r.id);
      if (d) (r.xpAfter = d.xp), (r.tierAfter = tierOf(d.xp));
    }
  res.attacker.wounded = Math.max(0, res.attacker.wounded);
  res.defender.wounded = Math.max(0, res.defender.wounded);

  const report: BattleReport = {
    id: g.nextBattleId++,
    turn: g.turn,
    provinceId,
    title: opt.title ?? `Battle of ${p.name}`,
    outcome: res.outcome,
    attackerSide,
    ambush: !!opt.ambush,
    siege: !!opt.siege,
    attacker: res.attacker,
    defender: res.defender,
    rounds: res.rounds,
    seenByPlayer: false,
  };
  g.battles.push(report);
  if (g.battles.length > 60) g.battles.splice(0, g.battles.length - 60);

  const attackerWon = isWin(res.outcome);
  const rebelOutcome = attackerSide === 'rebel' ? res.outcome : MIRROR[res.outcome];
  const rebelWon = isWin(rebelOutcome);
  const rebelReport = attackerSide === 'rebel' ? res.attacker : res.defender;
  const crownReport = attackerSide === 'rebel' ? res.defender : res.attacker;

  // Population ledger: the dead are gone; prisoners are dealt with by the victor.
  g.dead += res.attacker.killed + res.defender.killed;
  const s = g.rebellion.stats;
  s.battlesFought++;
  s.enemiesKilled += crownReport.killed;
  if (rebelWon) s.battlesWon++;

  // Captured crown soldiers: some take up the rebel cause, the rest are sent home.
  const rebelDivs = attackerSide === 'rebel' ? attackers : defenders;
  const crownCaptured = crownReport.captured;
  if (crownCaptured > 0) {
    const joiners = rebelWon ? Math.floor(crownCaptured * 0.2) : 0;
    const target = rebelDivs.find((d) => d.soldiers > 0);
    if (target && joiners > 0) {
      addSoldiers(target, joiners, 120);
      log(g, `${joiners} captured soldiers joined the rebellion.`, 'good');
    }
    const released = crownCaptured - (target ? joiners : 0);
    if (hasPerk(g, 'ransom') && released > 0) {
      g.rebellion.coin += released * 4;
      log(g, `${released} prisoners ransomed for ${released * 4} coin.`, 'good');
    }
    p.ruralPop += released;
  }
  // Captured rebels are hanged or sent to the mines.
  g.dead += rebelReport.captured;

  // Renown, alert, sympathy.
  g.rebellion.renown += rebelWon ? 12 + Math.round(crownReport.killed / 15) : rebelOutcome === 'stalemate' ? 5 : 2;
  addAlert(g, rebelWon ? B.alertBattleWon : 1);
  const shift = rebelWon ? 5 : rebelOutcome === 'stalemate' ? 1 : -4;
  p.sympathy = clamp(p.sympathy + shift, 0, 100);
  for (const n of neighborsOf(provinceId)) g.provinces[n].sympathy = clamp(g.provinces[n].sympathy + shift * 0.4, 0, 100);
  p.ruralProsperity = Math.max(0.1, p.ruralProsperity - 0.03);
  if (opt.siege) p.settlement.prosperity = Math.max(0.1, p.settlement.prosperity - 0.05);
  // A battle gives a band away: everyone for miles knows where it is.
  for (const d of rebelDivs) if (d.kind === 'rebelBand') (d.loud = true), (d.exposure = 100);
  // Fresh from a victory, a band has the initiative: it may get away from the next army that comes for it.
  for (const d of rebelDivs) if (d.kind === 'rebelBand') {
    if (rebelWon) d.freshWin = B.escapeWeeks;
    else delete d.freshWin;
  }

  log(g, `${report.title}: ${OUTCOME_LABEL[rebelOutcome]} for the rebellion.`, 'battle', report.id);

  // Leader's fate.
  if (bandInvolved && leaderBand) {
    const routed = rebelReport.result === 'routed' || rebelReport.result === 'destroyed';
    const escape = 1 - 0.25 * (g.upgrades.escape ?? 0);
    if (leaderBand.soldiers + leaderBand.wounded <= 0) {
      if (rng.chance(B.leaderCaptureOnDestroyed * escape)) endRun(g, `${g.rebellion.leader} was captured as the band was destroyed at ${p.name}.`);
      else {
        // The leader slips away, to another band if one is still in the field.
        const other = g.divisions.find((d) => d.kind === 'rebelBand' && d.id !== leaderBand.id && d.soldiers > 0);
        if (other) {
          g.rebellion.bandId = other.id;
          log(g, `${g.rebellion.leader} escaped the slaughter at ${p.name} and joined ${the(other.name)}.`, 'bad');
        } else log(g, `${g.rebellion.leader} escaped the slaughter at ${p.name}, alone.`, 'bad');
      }
    } else if (routed && rng.chance(B.leaderCaptureOnRout * escape * (attackerWon && attackerSide === 'crown' ? 1 : 0.6))) {
      endRun(g, `${g.rebellion.leader} was taken prisoner in the rout at ${p.name}.`);
    }
  }

  // Aftermath on the ground.
  const loserDivs = attackerWon ? defenders : res.outcome === 'stalemate' ? [] : attackers;
  const loserReport = attackerWon ? res.defender : res.attacker;
  if (loserReport.result === 'routed' || loserReport.result === 'withdrew') {
    // Beaten in their own streets by an enemy already inside, defenders fall back into the stronghold instead of fleeing.
    const holder = p.controller;
    const winners = loserDivs === attackers ? defenders : attackers;
    const fromInside = winners.every((d) => d.location === 'settlement');
    const holdOut = fromInside && !opt.siege && opt.walls === undefined ? loserDivs.filter((d) => d.location === 'settlement' && d.side === holder && d.soldiers > 0 && (d.side === 'crown' ? d.homeProvinceId === provinceId : d.kind === 'rebelGarrison')) : [];
    for (const d of holdOut) {
      d.fortified ??= 0;
      log(g, `${The(d.name)} fell back into the ${strongholdOf(p).name} of ${p.settlement.name} and barred the doors.`, d.side === 'crown' ? 'good' : 'bad');
    }
    // Raided defenders are beaten back, not driven off: they stay to guard what is left.
    const stay = opt.raid && loserDivs === defenders ? defenders : [];
    retreat(g, loserDivs.filter((d) => !holdOut.includes(d) && !stay.includes(d)), provinceId);
  }

  // Province changes hands?
  if (attackerSide === 'rebel' && opt.capture && attackerWon && divisionsIn(g, provinceId, 'crown').every((d) => d.soldiers === 0)) {
    for (const d of divisionsIn(g, provinceId, 'crown')) retreat(g, [d], provinceId);
    // The victors march in.
    for (const d of attackers) if (d.provinceId === provinceId) d.location = 'settlement';
    if (p.controller !== 'rebel') {
      p.controller = 'rebel';
      s.provincesTaken++;
      g.rebellion.renown += 25;
      addAlert(g, B.alertProvinceTaken);
      log(g, `${p.settlement.name} and the province of ${p.name} now fly the rebel banner!`, 'good');
    }
  }
  if (attackerSide === 'crown' && attackerWon && p.controller === 'rebel' && divisionsIn(g, provinceId, 'rebel').filter((d) => d.location === 'settlement').every((d) => d.soldiers === 0)) {
    p.controller = 'crown';
    for (const d of attackers) if (d.provinceId === provinceId) d.location = 'settlement';
    p.sympathy = clamp(p.sympathy - 8, 0, 100);
    log(g, `The Crown has retaken ${p.name}.`, 'bad');
  }

  cleanup(g);
  s.maxProvinces = Math.max(s.maxProvinces, g.provinces.filter((q) => q.controller === 'rebel').length);
  return report;
}

/** Defeated forces fall back to a friendly neighbouring province. */
export function retreat(g: GameState, divs: Division[], from: number): void {
  for (const d of divs) {
    if (d.provinceId !== from) continue;
    if (d.side === 'rebel' && d.kind === 'rebelGarrison') {
      // Local rebels melt back into the countryside.
      g.provinces[from].ruralPop += d.soldiers + d.wounded;
      d.soldiers = 0;
      d.wounded = 0;
      continue;
    }
    const opts = neighborsOf(from).map((n) => g.provinces[n]);
    const scored = opts
      .map((q) => {
        const enemies = divisionsIn(g, q.id, d.side === 'rebel' ? 'crown' : 'rebel').reduce((a, x) => a + x.soldiers, 0);
        const friendly = d.side === 'rebel' ? q.sympathy + (q.controller === 'rebel' ? 40 : 0) : 100 - q.sympathy + (q.controller === 'crown' ? 40 : 0);
        return { q, score: friendly - enemies / 20 + (d.side === 'crown' && q.id === d.homeProvinceId ? 30 : 0) };
      })
      .sort((a, b) => b.score - a.score);
    if (scored.length) d.provinceId = scored[0].q.id;
    d.location = 'outskirts';
    if (d.kind === 'rebelBand') d.exposure = Math.round((d.exposure ?? 0) * B.exposeCarryOnRetreat);
    if (d.side === 'crown') d.task = { type: 'return' };
    delete d.fortified;
  }
}

/**
 * Units holding out in a stronghold: each week some die and some slip over to the enemy in the streets. When no enemy is
 * left inside they come out; a handful too small to hold gives up.
 */
export function holdOut(g: GameState): void {
  for (const d of g.divisions) {
    if (d.fortified === undefined) continue;
    const p = g.provinces[d.provinceId];
    const foe = d.side === 'crown' ? 'rebel' : 'crown';
    const enemies = divisionsAt(g, d.provinceId, 'settlement', foe).filter((x) => x.soldiers > 0);
    const where = `the ${strongholdOf(p).name} of ${p.settlement.name}`;
    if (!enemies.length || d.location !== 'settlement') {
      delete d.fortified;
      if (d.soldiers > 0) log(g, `${The(d.name)} came out of ${where}.`);
      continue;
    }
    d.fortified++;
    d.morale = clamp(d.morale - B.holdoutMorale, 5, 100);
    const lost = Math.min(d.soldiers, Math.max(1, Math.round(d.soldiers * B.holdoutLoss)));
    const over = Math.round(lost * B.holdoutDefect);
    d.soldiers -= lost;
    g.dead += lost - over;
    if (over > 0) addSoldiers(enemies[0], over, d.xp);
    if (d.soldiers > 0 && d.soldiers <= B.holdoutSurrender) {
      // Too few to hold: they open the doors. The men go home; the wounded are carried out.
      p.settlement.pop += d.soldiers + d.wounded;
      d.soldiers = 0;
      d.wounded = 0;
      log(g, `The last of ${the(d.name)} gave up ${where}.`, d.side === 'crown' ? 'good' : 'bad');
    } else if (over > 0 || lost > over) {
      log(g, `Holding out in ${where}, ${the(d.name)} lost ${lost} men${over ? `; ${over} went over to ${the(enemies[0].name)}` : ''}.`, d.side === 'crown' ? 'good' : 'bad');
    }
  }
}

/** Drop divisions that no longer exist (except the leader's band, which lives while the leader does). */
export function cleanup(g: GameState): void {
  const gone = g.divisions.filter((d) => d.soldiers + d.wounded <= 0 && d.id !== g.rebellion.bandId);
  for (const d of gone) log(g, `${d.name} has ceased to exist.`, d.side === 'rebel' ? 'bad' : 'good');
  g.divisions = g.divisions.filter((d) => d.soldiers + d.wounded > 0 || d.id === g.rebellion.bandId);
  if (!g.divisions.some((d) => d.id === g.rebellion.activeBandId)) g.rebellion.activeBandId = g.rebellion.bandId;
}

export function endRun(g: GameState, reason: string): void {
  if (g.status !== 'playing') return;
  g.status = 'defeat';
  g.endReason = reason;
  log(g, reason, 'bad');
}
