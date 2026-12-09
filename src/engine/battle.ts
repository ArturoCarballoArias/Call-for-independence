import { gainXp, qualityOf, tierOf } from './experience';
import type { Rng } from './rng';
import type { BattleOutcome, Division, SideReport, Terrain } from './types';

export interface BattleOptions {
  terrain: Terrain;
  /** Defender sits behind walls of this level (0..3). */
  walls: number;
  /** Attacker struck by surprise. */
  ambush: boolean;
  /** Extra power multipliers (upgrades, renown...). */
  attackerBonus?: number;
  defenderBonus?: number;
  /** Ambush bonus multiplier for the first round. */
  ambushPower?: number;
  maxRounds?: number;
  /** Ambush strike: if neither side breaks, the attacker slips away after maxRounds with no pursuit. */
  hitAndRun?: boolean;
  /** Hit-and-run only: how many defenders can fight back, as a multiple of the attacker's men (default 4). */
  reach?: number;
  /** Share of the defender's casualties who die rather than fall wounded (default 0.4). */
  killShare?: number;
  /** Surprise tuning (defaults are a field ambush): first-volley lethality, defender morale shock, defender's round-1 answer. */
  shock?: number;
  panic?: number;
  reply?: number;
  /** Defenders fighting on ground they know (a rising in their own streets): power multiplier once surprise wears off. */
  homeGround?: number;
  /** Spread of each side's fortune of the day (default 0.35). Street fighting is more of a gamble. */
  fortune?: number;
  attackerName: string;
  defenderName: string;
}

export interface BattleResult {
  outcome: BattleOutcome;
  attacker: SideReport;
  defender: SideReport;
  rounds: string[];
  /** Soldiers captured from each side (taken by the enemy). */
  attackerCaptured: number;
  defenderCaptured: number;
}

interface Side {
  divs: Division[];
  start: number;
  before: Map<number, { soldiers: number; xp: number }>;
  killed: number;
  wounded: number;
  captured: number;
  morale: number;
  quality: number;
  state: 'fighting' | 'withdrew' | 'routed';
}

const TERRAIN_DEFENCE: Record<Terrain, number> = { plains: 1, forest: 1.2, hills: 1.25, marsh: 1.15 };

function strength(s: Side): number {
  return s.divs.reduce((a, d) => a + d.soldiers, 0);
}

function makeSide(divs: Division[]): Side {
  const start = divs.reduce((a, d) => a + d.soldiers, 0);
  const quality = start > 0 ? divs.reduce((a, d) => a + d.soldiers * qualityOf(d.xp), 0) / start : 1;
  const morale = start > 0 ? divs.reduce((a, d) => a + d.soldiers * d.morale, 0) / start : 50;
  return {
    divs,
    start,
    before: new Map(divs.map((d) => [d.id, { soldiers: d.soldiers, xp: d.xp }])),
    killed: 0,
    wounded: 0,
    captured: 0,
    morale,
    quality,
    state: 'fighting',
  };
}

/** Spread losses across a side's divisions in proportion to their strength. Returns actual losses applied. */
function applyLosses(s: Side, losses: number, rng: Rng, killedShare: number, capturedShare = 0): number {
  const total = strength(s);
  if (total <= 0) return 0;
  losses = Math.min(total, Math.round(losses));
  let applied = 0;
  s.divs.forEach((d, i) => {
    const share = i === s.divs.length - 1 ? losses - applied : Math.round((losses * d.soldiers) / total);
    const l = Math.min(d.soldiers, Math.max(0, share));
    d.soldiers -= l;
    applied += l;
    const captured = Math.round(l * capturedShare);
    const killed = Math.round((l - captured) * killedShare * rng.noise(0.15));
    const k = Math.min(l - captured, killed);
    s.captured += captured;
    s.killed += k;
    s.wounded += l - captured - k;
    d.wounded += l - captured - k;
  });
  return applied;
}

const breakPoint = (q: number) => 28 - (q - 1) * 25; // elites hold on longer

/**
 * A battle is fought in rounds. Each round both sides inflict casualties proportional to their
 * effective power (numbers × quality × morale × circumstances ± chance), so numbers matter
 * quadratically as in Lanchester's square law. Morale drains with losses and with being
 * outmatched; a side whose morale breaks routs, while a commander who sees the day is lost may
 * withdraw in order first. If neither yields the day ends inconclusively.
 */
export function fight(attackers: Division[], defenders: Division[], o: BattleOptions, rng: Rng): BattleResult {
  const A = makeSide(attackers.filter((d) => d.soldiers > 0));
  const D = makeSide(defenders.filter((d) => d.soldiers > 0));
  const rounds: string[] = [];
  const maxRounds = o.maxRounds ?? (o.walls > 0 ? 8 : 6);
  const terrain = TERRAIN_DEFENCE[o.terrain];
  const walls = 1 + 0.4 * o.walls;
  const lethality = 0.05;
  // Fortune of the day: leadership, weather, a misread order. Fixed for the whole battle.
  const fortuneA = rng.noise(o.fortune ?? 0.35);
  const fortuneD = rng.noise(o.fortune ?? 0.35);
  // A hit-and-run strike from cover: the column can barely answer, and the ambushers never face its full mass.
  // In a town's streets there is no column strung out on a road: the whole garrison can answer.
  const hitRunStrike = !!o.hitAndRun && o.ambush && !o.homeGround;

  for (let r = 1; r <= maxRounds; r++) {
    const a = strength(A);
    const d = strength(D);
    if (a <= 0 || d <= 0) break;
    let surprise = 1;
    if (o.ambush) surprise = r === 1 ? (o.ambushPower ?? 2.2) : r === 2 ? 1 + ((o.ambushPower ?? 2.2) - 1) * 0.4 : 1;
    const moraleF = (m: number) => 0.45 + m / 180;
    const pa = a * A.quality * moraleF(A.morale) * (o.attackerBonus ?? 1) * surprise * fortuneA * rng.noise(0.18);
    // Walls and ground help the defender; an ambushed force cannot use either at first.
    const ground = o.ambush && r <= 2 ? 1 : terrain * walls;
    // In a hit-and-run strike only the stretch of the column the band falls on can fight back.
    const engaged = hitRunStrike ? Math.min(d, a * (o.reach ?? 4)) : d;
    const home = o.homeGround && (!o.ambush || r >= 2) ? o.homeGround : 1;
    const pd = engaged * D.quality * moraleF(D.morale) * (o.defenderBonus ?? 1) * ground * home * (o.ambush && r === 1 ? (o.reply ?? 0.5) : 1) * (hitRunStrike ? (r === 1 ? 0.5 : 0.6) : 1) * fortuneD * rng.noise(0.18);

    // Losses per round are capped so a battle never ends in a single instant.
    // The first volley of an ambush is especially deadly.
    const shock = o.ambush && r === 1 ? (o.shock ?? 1.8) : 1;
    const lossD = Math.min(d * 0.35, pa * lethality * shock * (1 / (o.ambush && r <= 2 ? 1 : walls)));
    const lossA = Math.min(a * 0.35, pd * lethality);
    const la = applyLosses(A, lossA, rng, 0.4);
    const ld = applyLosses(D, lossD, rng, o.killShare ?? 0.4);

    // Morale drains with losses and with the feeling of being outmatched. Chance plays its part:
    // a fallen standard or a timely charge can swing a wavering line.
    const ratioA = pd / Math.max(1, pa);
    const ratioD = pa / Math.max(1, pd);
    const drain = (lost: number, start: number, ratio: number) =>
      ((lost / Math.max(1, start)) * 210 + Math.min(16, Math.max(0, ratio - 0.9) * 7) - (ratio < 0.75 ? 3 : 0)) * rng.noise(0.45) + rng.range(-1.5, 2.5);
    A.morale -= drain(la, A.start, hitRunStrike ? 0.9 : ratioA);
    D.morale -= drain(ld, D.start, ratioD);
    // Ambushed troops panic easily.
    if (o.ambush && r === 1) D.morale -= o.panic ?? 22 * ((o.ambushPower ?? 2.2) / 2.2);

    let note = `Round ${r}: ${o.attackerName} lose ${la}, ${o.defenderName} lose ${ld}.`;
    if (o.ambush && r === 1) note = `Round 1: the ambush springs! ${o.defenderName} lose ${ld}, ${o.attackerName} lose ${la}.`;
    rounds.push(note);

    // Break or withdraw?
    const lostA = 1 - strength(A) / Math.max(1, A.start);
    const lostD = 1 - strength(D) / Math.max(1, D.start);
    const aBreaks = A.morale < breakPoint(A.quality) || strength(A) <= 0;
    const dBreaks = D.morale < breakPoint(D.quality) || strength(D) <= 0;
    if (aBreaks || dBreaks) {
      if (aBreaks && dBreaks) {
        // Both shaken: the weaker breaks, the other stays.
        if (A.morale < D.morale) A.state = 'routed';
        else D.state = 'routed';
      } else if (aBreaks) A.state = 'routed';
      else D.state = 'routed';
      break;
    }
    // An attacker failing against walls or a defender heavily outmatched may withdraw in good order.
    if (!hitRunStrike && r >= 2 && lostA > (o.walls > 0 ? 0.12 : 0.22) && ratioA > 1.15 && rng.chance(o.walls > 0 ? 0.6 : 0.5)) {
      A.state = 'withdrew';
      break;
    }
    if (r >= 2 && lostD > 0.22 && ratioD > 1.3 && o.walls === 0 && rng.chance(0.5)) {
      D.state = 'withdrew';
      break;
    }
  }

  // Hit and run: the ambushers melt away before the column can turn on them.
  const hitRun = !!o.hitAndRun && A.state === 'fighting' && D.state === 'fighting' && strength(A) > 0;

  // Pursuit.
  const pursue = (loser: Side, winner: Side, routed: boolean, winnerName: string, loserName: string, takePrisoners = true) => {
    const winnerPower = strength(winner) * winner.quality;
    const loserPower = Math.max(1, strength(loser) * loser.quality);
    const ratio = Math.min(3, winnerPower / loserPower);
    const frac = routed ? 0.08 + 0.07 * ratio : 0.02 + 0.02 * ratio;
    const before = strength(loser);
    const n = applyLosses(loser, before * frac * rng.noise(0.3), rng, 0.35, takePrisoners ? (routed ? 0.45 : 0.15) : 0);
    // A beaten side abandons many of its wounded on the field.
    let abandoned = 0;
    for (const d of loser.divs) {
      // Hit-and-run raiders leave at once: the wounded are carried off by their own side.
      const left = takePrisoners ? Math.round(d.wounded * (routed ? 0.5 : 0.2)) : 0;
      d.wounded -= left;
      abandoned += left;
    }
    const taken = takePrisoners ? Math.round(abandoned * 0.6) : 0;
    loser.captured += taken;
    loser.killed += abandoned - taken;
    loser.wounded -= abandoned;
    rounds.push(
      routed
        ? `${loserName} break and flee. ${winnerName} pursue, cutting down or capturing ${n + abandoned} more.`
        : `${loserName} fall back, losing ${n + abandoned} in the retreat.`,
    );
  };
  if (o.hitAndRun && A.state !== 'routed' && (D.state === 'routed' || D.state === 'withdrew')) {
    // Ambushers melt away: they never stay to run down a broken column.
    // Only stragglers are cut down: a light pursuit, whether the column broke or fell back.
    pursue(D, A, false, o.attackerName, o.defenderName, false);
    rounds[rounds.length - 1] += ` ${o.attackerName} vanish before they can rally.`;
  } else if (A.state === 'routed') pursue(A, D, true, o.defenderName, o.attackerName);
  else if (A.state === 'withdrew') pursue(A, D, false, o.defenderName, o.attackerName);
  else if (D.state === 'routed') pursue(D, A, true, o.attackerName, o.defenderName);
  else if (D.state === 'withdrew') pursue(D, A, false, o.attackerName, o.defenderName);
  else if (hitRun) rounds.push(`${o.attackerName} vanish into the country before ${o.defenderName} can form up.`);
  else rounds.push('Night falls. Neither side gives way and the field is left undecided.');

  const lostA = 1 - strength(A) / Math.max(1, A.start);
  const lostD = 1 - strength(D) / Math.max(1, D.start);
  let outcome: BattleOutcome;
  if (D.state === 'routed' || strength(D) <= 0) outcome = lostA > 0.3 ? 'pyrrhic_victory' : lostD > 0.4 && lostA < 0.15 ? 'decisive_victory' : 'victory';
  else if (D.state === 'withdrew') outcome = lostA > 0.3 ? 'pyrrhic_victory' : 'victory';
  else if (A.state === 'routed') outcome = lostA > 0.55 ? 'rout' : 'defeat';
  else if (A.state === 'withdrew') outcome = 'repulsed';
  else if (hitRun) outcome = 'ambush_success';
  else outcome = 'stalemate';
  if (o.hitAndRun && A.state === 'fighting') A.state = 'withdrew';

  // Experience: everyone who survives learns; more from beating better men.
  const attackerWon = isWin(outcome);
  const defenderWon = ['repulsed', 'defeat', 'rout'].includes(outcome);
  const award = (s: Side, enemy: Side, won: boolean, drawn: boolean) => {
    const rel = Math.min(2, enemy.quality / s.quality);
    const sizeRel = Math.min(2, Math.sqrt(enemy.start / Math.max(1, s.start)));
    const base = 15 + rounds.length * 4;
    // Even a beating teaches the survivors something, the wounded included.
    const amount = base * rel * (0.6 + 0.4 * sizeRel) * (won ? 1.6 : drawn ? 1.1 : 0.8);
    for (const d of s.divs) if (d.soldiers + d.wounded > 0) gainXp(d, amount * (d.xp > 600 ? 0.5 : 1));
  };
  award(A, D, attackerWon, outcome === 'stalemate');
  award(D, A, defenderWon, outcome === 'stalemate');

  // Morale afterwards.
  const after = (s: Side, won: boolean) => {
    for (const d of s.divs) d.morale = Math.max(5, Math.min(100, won ? Math.max(s.morale, 50) + 12 : s.state === 'routed' ? 15 : Math.max(20, s.morale)));
  };
  after(A, attackerWon);
  after(D, defenderWon);

  const report = (s: Side, name: string): SideReport => ({
    name,
    start: s.start,
    killed: s.killed,
    wounded: s.wounded,
    captured: s.captured,
    end: strength(s),
    result: strength(s) <= 0 && s.divs.every((d) => d.wounded === 0) ? 'destroyed' : s.state === 'fighting' ? 'held' : s.state,
    divisions: s.divs.map((d) => {
      const b = s.before.get(d.id)!;
      return { id: d.id, name: d.name, before: b.soldiers, after: d.soldiers, tierBefore: tierOf(b.xp), tierAfter: tierOf(d.xp), xpBefore: b.xp, xpAfter: d.xp };
    }),
  });
  return {
    outcome,
    attacker: report(A, o.attackerName),
    defender: report(D, o.defenderName),
    rounds,
    attackerCaptured: A.captured,
    defenderCaptured: D.captured,
  };
}

export const OUTCOME_LABEL: Record<BattleOutcome, string> = {
  decisive_victory: 'Decisive Victory',
  victory: 'Victory',
  pyrrhic_victory: 'Pyrrhic Victory',
  stalemate: 'Stalemate',
  repulsed: 'Repulsed',
  defeat: 'Defeat',
  rout: 'Rout',
  ambush_success: 'Ambush Sprung',
};

/** The same outcome seen from the other side. */
export const MIRROR: Record<BattleOutcome, BattleOutcome> = {
  decisive_victory: 'rout',
  victory: 'defeat',
  pyrrhic_victory: 'defeat',
  stalemate: 'stalemate',
  repulsed: 'victory',
  defeat: 'victory',
  rout: 'decisive_victory',
  ambush_success: 'defeat',
};

export function isWin(o: BattleOutcome): boolean {
  return o === 'decisive_victory' || o === 'victory' || o === 'pyrrhic_victory' || o === 'ambush_success';
}
