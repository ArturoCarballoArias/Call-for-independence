import { B } from './balance';
import { blendXp } from './experience';
import { ambushReward, applyAmbushReward, battlePlan, clampRearguard, escapeChance, openBattle, pendingForces, retreatOdds, sneakChance } from './plans';
import { rebelRecruitable, recruitRebels, RECRUIT_ROLL, transferSoldiers } from './recruitment';
import type { AmbushGoal, Division, GameState, PendingAttack } from './types';
import { activeBand, addAlert, addExposure, clamp, strongholdOf, divisionsAt, divisionsIn, fmt, hasPerk, isAdjacent, isExposed, log, neighborsOf, rebelBands, rngOf, the, The } from './util';
import { restHeals } from './outlook';
import { checkLevelUp } from './perks';
import type { Rng } from './rng';
import { engage, retreat } from './war';

export type RebelAction =
  | { type: 'move'; to: number }
  /** `max`: the most men the player is willing to pay for (default: as many as answer). */
  | { type: 'recruit'; max?: number }
  | { type: 'agitate' }
  | { type: 'raidCountryside' }
  | { type: 'raidSettlement' }
  /** Without a target: take the settlement (or clear the band's place in a rebel province). With one: attack that unit openly. */
  | { type: 'attack'; targetId?: number }
  /** A short hit-and-run strike for a goal (default 'kill'); if spotted it becomes an open battle. */
  | { type: 'ambush'; targetId: number; goal?: AmbushGoal }
  | { type: 'hide' }
  | { type: 'lieInWait' }
  | { type: 'rest' }
  | { type: 'enterSettlement' }
  | { type: 'leaveSettlement' }
  | { type: 'detach'; count: number }
  | { type: 'absorb'; divisionId: number }
  | { type: 'command'; bandId: number }
  | { type: 'split'; count: number };

export type AttackChoice = { type: 'fight' } | { type: 'retreat'; rearguard: number } | { type: 'escape' };

export interface ActionResult {
  ok: boolean;
  message: string;
  battleId?: number;
}

const FREE: RebelAction['type'][] = ['detach', 'absorb', 'command', 'split'];

export const MAX_BANDS = 3;
const SPLIT_NAMES = ['Second Company', 'Third Company', 'Fourth Company', 'Fifth Company', 'Sixth Company'];

/** Forced March perk: this move would cost no action. */
export function isFreeMove(g: GameState, a: RebelAction): boolean {
  return a.type === 'move' && hasPerk(g, 'forcedMarch') && !g.rebellion.freeMoveUsed;
}

const fortifiedMsg = (g: GameState, t: Division) => `They hold the ${strongholdOf(g.provinces[t.provinceId]).name}: storm it to take the town.`;
const crownAt = (g: GameState, pid: number, place: Division['location']) => divisionsAt(g, pid, place, 'crown').filter((d) => d.soldiers > 0);

/** Why an action is not possible right now (null if it is). */
export function blocked(g: GameState, a: RebelAction): string | null {
  if (g.status !== 'playing') return 'The rebellion is over.';
  if (g.pendingAttacks.length) return 'Answer the attack first.';
  if (g.rebellion.perkChoices) return 'Choose a perk first.';
  const b = activeBand(g);
  if (!b) return 'No band.';
  if (!FREE.includes(a.type) && !isFreeMove(g, a) && g.rebellion.actionsLeft <= 0) return 'No actions left this week.';
  const p = g.provinces[b.provinceId];
  const needMen = () => (b.soldiers <= 0 ? 'Your band has no fighting men.' : null);
  const outside = () => (b.location === 'settlement' ? 'Leave the settlement first.' : null);
  switch (a.type) {
    case 'move':
      if (!isAdjacent(b.provinceId, a.to)) return 'Too far: you can only move to a neighbouring province.';
      return outside();
    case 'recruit':
      if (rebelRecruitable(g, p) <= 0) return 'Nobody here is willing to join.';
      if (a.max !== undefined && a.max < 1) return 'Choose how many men to take.';
      return g.rebellion.coin < 3 ? 'Not enough coin.' : null;
    case 'agitate':
      return null;
    case 'raidCountryside':
      return p.controller === 'rebel' ? 'You will not plunder your own people.' : (outside() ?? needMen());
    case 'raidSettlement':
      return p.controller === 'rebel' ? 'You hold this settlement.' : needMen();
    case 'attack': {
      if (a.targetId !== undefined) {
        const t = g.divisions.find((d) => d.id === a.targetId);
        if (!t || t.side !== 'crown' || t.soldiers <= 0) return 'Target not found.';
        if (t.provinceId !== b.provinceId || t.location !== b.location) return 'They are not where your band is.';
        if (t.fortified !== undefined) return fortifiedMsg(g, t);
        return needMen();
      }
      if (p.controller === 'rebel' && !crownAt(g, p.id, b.location).length) return 'No enemy here.';
      return needMen();
    }
    case 'ambush': {
      const t = g.divisions.find((d) => d.id === a.targetId);
      if (!t || t.side !== 'crown' || t.soldiers <= 0) return 'Target not found.';
      if (t.fortified !== undefined) return fortifiedMsg(g, t);
      if (isExposed(b)) return 'Your band is exposed: nobody will be surprised.';
      if (t.provinceId === b.provinceId) return t.location === b.location ? needMen() : t.location === 'settlement' ? 'They are inside the walls.' : 'They are outside the walls.';
      if (!isAdjacent(t.provinceId, b.provinceId)) return 'Target is too far away.';
      if (t.command === 'garrison' || t.task.type === 'home' || t.location !== 'outskirts') return 'Only marching armies can be reached in a neighbouring province.';
      return outside() ?? needMen();
    }
    case 'hide':
    case 'rest':
      return null;
    case 'lieInWait':
      return outside() ?? needMen();
    case 'enterSettlement':
      if (b.location === 'settlement') return 'Already inside.';
      if (p.controller === 'crown' && isExposed(b)) return 'You are exposed: the gates are watched.';
      return null;
    case 'leaveSettlement':
      return b.location === 'outskirts' ? 'Already outside.' : null;
    case 'detach':
      if (p.controller !== 'rebel') return 'You can only garrison a province you hold.';
      if (b.location !== 'settlement') return 'Enter the settlement to leave a garrison.';
      return a.count >= 1 && a.count < b.soldiers ? null : 'Invalid number of men.';
    case 'absorb': {
      const t = g.divisions.find((d) => d.id === a.divisionId);
      if (t && t.id === g.rebellion.bandId) return "The leader's band cannot be absorbed.";
      if (!t || t.side !== 'rebel' || t.provinceId !== b.provinceId || t.id === b.id) return 'No such unit here.';
      return t.location === b.location ? null : t.location === 'settlement' ? 'Enter the settlement first.' : 'Leave the settlement first.';
    }
    case 'command': {
      const t = g.divisions.find((d) => d.id === a.bandId);
      return t && t.kind === 'rebelBand' ? null : 'No such band.';
    }
    case 'split':
      if (!hasPerk(g, 'hiddenNetwork')) return 'Requires the Hidden Network perk.';
      if (rebelBands(g).length >= MAX_BANDS) return `At most ${MAX_BANDS} bands.`;
      return a.count >= 10 && a.count <= b.soldiers - 10 ? null : 'Each band needs at least 10 men.';
  }
}

export function perform(g: GameState, a: RebelAction): ActionResult {
  const why = blocked(g, a);
  if (why) return { ok: false, message: why };
  const rng = rngOf(g);
  const b = activeBand(g)!;
  const r = g.rebellion;
  if (isFreeMove(g, a)) r.freeMoveUsed = true;
  else if (!FREE.includes(a.type)) r.actionsLeft--;
  if (!FREE.includes(a.type) && a.type !== 'hide' && a.type !== 'lieInWait') b.stance = 'none';
  const res = act(g, a, b, rng);
  checkLevelUp(g);
  return res;
}

/** "the Lances'" / "the Watch's". */
const possessive = (name: string) => (name.endsWith('s') ? `${name}'` : `${name}'s`);

const beaten = (o: string) => ['repulsed', 'defeat', 'rout'].includes(o);

function act(g: GameState, a: RebelAction, b: Division, rng: Rng): ActionResult {
  const r = g.rebellion;
  const p = g.provinces[b.provinceId];
  const foragers = hasPerk(g, 'foragers');
  const loot = (amount: number) => {
    const carry = (b.soldiers * 5 + 25) * (foragers ? 1.4 : 1);
    const got = Math.round(Math.min(amount * (foragers ? 1.4 : 1), carry) * rng.range(0.8, 1.1));
    r.coin += got;
    return got;
  };

  switch (a.type) {
    case 'move': {
      b.provinceId = a.to;
      b.location = 'outskirts';
      b.exposure = Math.round((b.exposure ?? 0) * B.exposeCarryOnMove);
      const q = g.provinces[a.to];
      const msg = `${The(b.name)} marched to ${q.name}.`;
      log(g, msg);
      return { ok: true, message: msg };
    }
    case 'recruit': {
      const n = recruitRebels(g, b, p, a.max ?? Infinity, rng.range(RECRUIT_ROLL.min, RECRUIT_ROLL.max));
      addAlert(g, p.controller === 'rebel' ? B.alertRecruit / 2 : B.alertRecruit);
      addExposure(b, B.exposeRecruit);
      if (rng.chance(0.35)) b.loud = true;
      const msg = n > 0 ? `${n} men from ${p.name} took up arms.` : 'No one answered the call.';
      log(g, msg, n > 0 ? 'good' : 'info');
      return { ok: true, message: msg };
    }
    case 'agitate': {
      const gain = rng.range(6, 10) * (1 + 0.25 * (g.upgrades.agitator ?? 0)) * (1 - p.sympathy / 120);
      p.sympathy = clamp(p.sympathy + gain, 0, 100);
      const spread = hasPerk(g, 'firebrand') ? 0.5 : 0.15;
      for (const n of neighborsOf(p.id)) g.provinces[n].sympathy = clamp(g.provinces[n].sympathy + gain * spread, 0, 100);
      addAlert(g, B.alertAgitate);
      addExposure(b, B.exposeAgitate);
      r.renown += 2;
      const msg = `Your words spread through ${p.name}. Sympathy +${gain.toFixed(1)}.`;
      log(g, msg, 'good');
      return { ok: true, message: msg };
    }
    case 'raidCountryside': {
      b.loud = true;
      addAlert(g, B.alertRaid);
      addExposure(b, B.exposeRaidOutskirts);
      let battleId: number | undefined;
      const plan = battlePlan(g, b, a);
      if (plan) {
        const rep = engage(g, plan.attackers, plan.defenders, plan.provinceId, plan.opt);
        battleId = rep.id;
        if (beaten(rep.outcome)) return { ok: true, message: `The raid on the farms of ${p.name} was beaten off.`, battleId };
      }
      const got = loot(p.ruralPop * p.ruralProsperity * 0.025);
      const slain = Math.floor(p.ruralPop * 0.002);
      p.ruralPop -= slain;
      g.dead += slain;
      p.ruralProsperity = Math.max(0.1, p.ruralProsperity - 0.1);
      p.sympathy = clamp(p.sympathy - (foragers ? 3 : 7), 0, 100);
      r.renown += 3;
      const msg = `Raided the farms of ${p.name} for ${fmt(got)} coin. The locals will not forget it.`;
      log(g, msg, 'good');
      return { ok: true, message: msg, battleId };
    }
    case 'raidSettlement': {
      const inside = b.location === 'settlement';
      b.loud = true;
      addAlert(g, B.alertRaid);
      addExposure(b, B.exposeRaidSettlement);
      let battleId: number | undefined;
      const plan = battlePlan(g, b, a);
      if (plan) {
        const rep = engage(g, plan.attackers, plan.defenders, plan.provinceId, plan.opt);
        battleId = rep.id;
        if (beaten(rep.outcome)) return { ok: true, message: `The raid on ${p.settlement.name} was beaten off.`, battleId };
      }
      // From inside the walls the raiders reach the merchants' stores, not just the market stalls.
      const got = loot(p.settlement.pop * p.settlement.prosperity * 0.04 * (inside ? 1.5 : 1));
      p.settlement.prosperity = Math.max(0.1, p.settlement.prosperity - 0.08);
      p.sympathy = clamp(p.sympathy - (foragers ? 2 : 4), 0, 100);
      r.renown += 5;
      const msg = `Raided ${p.settlement.name} and carried off ${fmt(got)} coin.`;
      log(g, msg, 'good');
      return { ok: true, message: msg, battleId };
    }
    case 'attack': {
      const plan = battlePlan(g, b, a);
      addAlert(g, B.alertAttack);
      b.loud = true;
      b.exposure = 100;
      if (!plan) {
        if (p.controller !== 'rebel') {
          p.controller = 'rebel';
          b.location = 'settlement';
          r.stats.provincesTaken++;
          r.renown += 20;
          addAlert(g, B.alertProvinceTaken);
          log(g, `${p.settlement.name} opened its gates. ${p.name} is yours.`, 'good');
        }
        return { ok: true, message: `${p.name} taken without a fight.` };
      }
      if (plan.opt.ambush && plan.opt.rising && rng.chance(plan.spotChance ?? 0)) {
        // Betrayed: the garrison is ready in its own streets.
        addAlert(g, B.alertSpotted);
        const rep = engage(g, plan.attackers, plan.defenders, plan.provinceId, { ...openBattle(plan.opt), title: `Betrayed rising in ${p.settlement.name}` });
        rep.risingBetrayed = true;
        log(g, `Someone talked: the garrison of ${p.settlement.name} was ready for the rising.`, 'bad');
        return { ok: true, message: 'The plot was betrayed: the garrison was ready.', battleId: rep.id };
      }
      const rep = engage(g, plan.attackers, plan.defenders, plan.provinceId, plan.opt);
      return { ok: true, message: rep.title, battleId: rep.id };
    }
    case 'ambush': {
      const t = g.divisions.find((d) => d.id === a.targetId)!;
      const plan = battlePlan(g, b, a)!;
      const goal = a.goal ?? 'kill';
      if (t.provinceId !== b.provinceId) {
        b.provinceId = t.provinceId;
        b.location = t.location;
      }
      const spotted = rng.chance(plan.spotChance ?? 0);
      b.loud = true;
      addAlert(g, B.alertAttack);
      const where = g.provinces[t.provinceId].name;
      const rep = spotted
        ? engage(g, [b], [t], t.provinceId, { ...openBattle(plan.opt), title: `Failed ambush at ${where}` })
        : engage(g, [b], [t], t.provinceId, plan.opt);
      rep.ambushGoal = goal;
      rep.ambushResult = { sprung: !spotted };
      // Word spreads: the column, and everyone hunting this band, is on guard for a while.
      for (const d of g.divisions) if (d.id === t.id || (d.task.type === 'hunt' && d.task.bandId === b.id)) d.wary = B.waryWeeks;
      if (spotted) addAlert(g, B.alertSpotted);
      if (spotted) return { ok: true, message: 'They spotted you: it became an open battle.', battleId: rep.id };
      const d = rep.defender;
      const reward = ambushReward(g, b, t, d.start, (d.start - d.end) / Math.max(1, d.start), goal);
      applyAmbushReward(g, t, reward);
      rep.ambushResult = { sprung: true, coin: reward.coin, burned: reward.burned };
      if (reward.coin) log(g, `The ambushers carried off ${fmt(reward.coin)} coin from ${possessive(the(t.name))} pay chest.`, 'good');
      if (reward.burned) log(g, `${fmt(reward.burned)} coin of ${possessive(the(t.name))} supplies went up in flames. The column turns back.`, 'good');
      return { ok: true, message: 'The ambush was sprung.', battleId: rep.id };
    }
    case 'hide':
      b.stance = 'hidden';
      b.morale = clamp(b.morale + 4, 0, 100);
      addAlert(g, -1);
      log(g, `${The(b.name)} is lying low in ${p.name}.`);
      return { ok: true, message: 'You lie low. Harder to find, and talk of you dies down faster.' };
    case 'lieInWait':
      b.stance = 'ambush';
      log(g, `${The(b.name)} lies in wait in ${p.name}.`);
      return { ok: true, message: 'Any enemy column entering this province this week will be ambushed.' };
    case 'rest': {
      const healed = restHeals(b);
      b.wounded -= healed;
      b.soldiers += healed;
      b.morale = clamp(b.morale + 15, 0, 100);
      const who = healed === 0 ? 'No one is wounded.' : healed === 1 ? '1 wounded man returns to the ranks.' : `${healed} wounded return to the ranks.`;
      return { ok: true, message: `The band rests. ${who}` };
    }
    case 'enterSettlement': {
      const s = p.settlement;
      if (p.controller === 'rebel') {
        b.location = 'settlement';
        const msg = `${The(b.name)} entered ${s.name}.`;
        log(g, msg);
        return { ok: true, message: msg };
      }
      const caught = rng.chance(sneakChance(g, b));
      addExposure(b, B.exposeSneak);
      b.location = 'settlement';
      if (caught) {
        b.exposure = 100;
        addAlert(g, B.alertSpotted);
        const msg = `The watch of ${s.name} spotted ${the(b.name)} slipping through the gates!`;
        log(g, msg, 'bad');
        return { ok: true, message: msg };
      }
      const msg = `${The(b.name)} slipped into ${s.name} unnoticed.`;
      log(g, msg, 'good');
      return { ok: true, message: msg };
    }
    case 'leaveSettlement': {
      b.location = 'outskirts';
      const msg = `${The(b.name)} left ${p.settlement.name} for the outskirts.`;
      log(g, msg);
      return { ok: true, message: msg };
    }
    case 'detach': {
      let gar = divisionsIn(g, p.id, 'rebel').find((d) => d.kind === 'rebelGarrison');
      if (!gar) {
        gar = { id: g.nextDivisionId++, name: `${p.settlement.name} Free Guard`, side: 'rebel', command: 'rebel', kind: 'rebelGarrison', stateId: null, homeProvinceId: p.id, provinceId: p.id, location: 'settlement', soldiers: 0, wounded: 0, xp: b.xp, morale: b.morale, targetStrength: a.count, task: { type: 'home' } };
        g.divisions.push(gar);
      }
      const n = transferSoldiers(b, gar, a.count);
      gar.targetStrength = Math.max(gar.targetStrength, gar.soldiers);
      const msg = `${n} men left to hold ${p.settlement.name}.`;
      log(g, msg);
      return { ok: true, message: msg };
    }
    case 'absorb': {
      const t = g.divisions.find((d) => d.id === a.divisionId)!;
      const n = transferSoldiers(t, b, t.soldiers);
      b.wounded += t.wounded;
      t.wounded = 0;
      g.divisions = g.divisions.filter((d) => d.id !== t.id);
      const msg = `${n} men of ${the(t.name)} joined ${the(b.name)}.`;
      log(g, msg);
      return { ok: true, message: msg };
    }
    case 'command': {
      r.activeBandId = a.bandId;
      const t = g.divisions.find((d) => d.id === a.bandId)!;
      return { ok: true, message: `Now commanding ${the(t.name)}.` };
    }
    case 'split': {
      const used = new Set(g.divisions.map((d) => d.name));
      const name = SPLIT_NAMES.map((n) => `The ${n}`).find((n) => !used.has(n)) ?? `The ${p.name} Band`;
      const nb: Division = { id: g.nextDivisionId++, name, side: 'rebel', command: 'rebel', kind: 'rebelBand', stateId: null, homeProvinceId: p.id, provinceId: p.id, location: b.location, soldiers: 0, wounded: 0, xp: b.xp, morale: b.morale, targetStrength: a.count, task: { type: 'home' }, stance: 'none', loud: false, exposure: b.exposure ?? 0, ...(b.freshWin ? { freshWin: b.freshWin } : {}) };
      g.divisions.push(nb);
      const n = transferSoldiers(b, nb, a.count);
      nb.xp = b.xp; // same men, same experience
      r.activeBandId = nb.id;
      const msg = `${n} men formed ${the(name)}. You now command it.`;
      log(g, msg, 'good');
      return { ok: true, message: msg };
    }
  }
}

/**
 * Answer a Crown attack on a band: stand and fight, or slip away while a rearguard holds them off.
 * A retreat can fail (see retreatOdds): then the whole band is caught and must fight.
 * A band fresh from a victory (pa.escape === 'open') may first try to escape whole; if that fails the attack stays
 * pending and the player still chooses to fight or retreat.
 */
export function resolveAttack(g: GameState, id: number, choice: AttackChoice): ActionResult {
  const i = g.pendingAttacks.findIndex((x) => x.id === id);
  if (i < 0 || g.status !== 'playing') return { ok: false, message: 'No such attack.' };
  const pa = g.pendingAttacks[i];
  const f = pendingForces(g, pa);
  if (choice.type === 'escape' && f) {
    if (pa.escape !== 'open') return { ok: false, message: 'There is no time left to escape.' };
    return tryEscape(g, pa, f);
  }
  const odds = f && choice.type === 'retreat' ? retreatOdds(g, pa, choice.rearguard) : 0;
  g.pendingAttacks.splice(i, 1);
  if (!f) return { ok: true, message: 'The threat has passed.' };
  const rng = rngOf(g);
  const p = g.provinces[pa.provinceId];
  const b = f.band;
  for (const d of f.attackers) d.location = pa.location;
  const res = (r: ActionResult) => (checkLevelUp(g), r);

  const stand = (title: string, caught = false): ActionResult => {
    const defenders = [b, ...f.garrisons].filter((d) => d.soldiers > 0);
    if (!defenders.length) {
      retreat(g, [b], p.id);
      const msg = `${The(b.name)} had no one left to fight and scattered to ${g.provinces[b.provinceId].name}.`;
      log(g, msg, 'bad');
      return { ok: true, message: msg };
    }
    // Caught strung out on the march, the band cannot use walls and takes the first blow.
    const rep = engage(g, f.attackers, defenders, p.id, caught ? { ambush: true, title } : { siege: pa.siege, title });
    return { ok: true, message: rep.title, battleId: rep.id };
  };

  if (choice.type !== 'retreat') return res(stand(pa.siege ? `Siege of ${p.settlement.name}` : `Battle of ${p.name}`));

  if (rng.chance(odds)) {
    log(g, `${The(b.name)} tried to slip away from ${p.name}, but the enemy closed in.`, 'bad');
    const r = stand(`Caught retreating at ${p.name}`, true);
    return res({ ...r, message: `The retreat failed: ${the(b.name)} was caught and had to fight.` });
  }

  // The rearguard stays behind to hold the enemy while the band gets away.
  const n = clampRearguard(b, choice.rearguard);
  let rg: Division | null = null;
  if (n > 0) {
    rg = { id: g.nextDivisionId++, name: `${b.name} Rearguard`, side: 'rebel', command: 'rebel', kind: 'rebelBand', stateId: null, homeProvinceId: p.id, provinceId: p.id, location: pa.location, soldiers: 0, wounded: 0, xp: b.xp, morale: b.morale, targetStrength: n, task: { type: 'home' }, stance: 'none', loud: false, exposure: 100 };
    g.divisions.push(rg);
    transferSoldiers(b, rg, n);
    rg.xp = b.xp;
  }
  retreat(g, [b], p.id);
  b.stance = 'none';
  // The enemy sees which way you went: their hunters will follow.
  g.intel.sightings[b.id] = { provinceId: b.provinceId, age: 0 };
  const to = g.provinces[b.provinceId];
  const screen = [...(rg ? [rg] : []), ...f.garrisons];
  let battleId: number | undefined;
  if (screen.length) {
    const rep = engage(g, f.attackers, screen, p.id, { siege: pa.siege, maxRounds: 3, title: `Rearguard action at ${p.name}` });
    battleId = rep.id;
  }
  // Survivors of the rearguard catch up with the band, wounded and all.
  if (rg && g.divisions.includes(rg)) {
    b.xp = blendXp(b.soldiers, b.xp, rg.soldiers, rg.xp);
    b.soldiers += rg.soldiers;
    b.wounded += rg.wounded;
    rg.soldiers = 0;
    rg.wounded = 0;
    g.divisions = g.divisions.filter((d) => d.id !== rg!.id);
  }
  const msg = `${The(b.name)} slipped away to ${to.name}${n > 0 ? `, covered by a rearguard of ${n}` : ''}.`;
  log(g, msg, 'good');
  return res({ ok: true, message: msg, battleId });
}

function tryEscape(g: GameState, pa: PendingAttack, f: NonNullable<ReturnType<typeof pendingForces>>): ActionResult {
  const p = g.provinces[pa.provinceId];
  const b = f.band;
  if (!rngOf(g).chance(escapeChance(g, pa))) {
    pa.escape = 'failed';
    const msg = `${The(b.name)} tried to leave ${p.name} before the enemy arrived, but was cut off.`;
    log(g, msg, 'bad');
    return { ok: true, message: msg };
  }
  g.pendingAttacks = g.pendingAttacks.filter((x) => x.id !== pa.id);
  retreat(g, [b], p.id);
  b.stance = 'none';
  // Gone before they arrived: the Crown no longer knows where the band is.
  delete g.intel.sightings[b.id];
  // An army come for a rebel town is still outside it; any garrison left there faces it next week.
  if (p.controller === 'rebel') for (const d of f.attackers) d.location = 'outskirts';
  const msg = `${The(b.name)} got away to ${g.provinces[b.provinceId].name} before the enemy closed in.`;
  log(g, msg, 'good');
  return { ok: true, message: msg };
}

export { retreat };
