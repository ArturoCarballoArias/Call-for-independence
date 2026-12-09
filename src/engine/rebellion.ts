import { B } from './balance';
import { rebelRecruitable, recruitRebels, transferSoldiers } from './recruitment';
import type { Division, GameState } from './types';
import { activeBand, addAlert, clamp, divisionsIn, fmt, hasPerk, isAdjacent, log, neighborsOf, rebelBands, rngOf, the, The } from './util';
import { checkLevelUp } from './perks';
import type { Rng } from './rng';
import { engage, retreat } from './war';

export type RebelAction =
  | { type: 'move'; to: number }
  | { type: 'recruit' }
  | { type: 'agitate' }
  | { type: 'raidCountryside' }
  | { type: 'raidSettlement' }
  | { type: 'attack' }
  | { type: 'ambush'; targetId: number }
  | { type: 'hide' }
  | { type: 'lieInWait' }
  | { type: 'rest' }
  | { type: 'detach'; count: number }
  | { type: 'absorb'; divisionId: number }
  | { type: 'command'; bandId: number }
  | { type: 'split'; count: number };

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

/** Why an action is not possible right now (null if it is). */
export function blocked(g: GameState, a: RebelAction): string | null {
  if (g.status !== 'playing') return 'The rebellion is over.';
  if (g.rebellion.perkChoices) return 'Choose a perk first.';
  const b = activeBand(g);
  if (!b) return 'No band.';
  if (!FREE.includes(a.type) && !isFreeMove(g, a) && g.rebellion.actionsLeft <= 0) return 'No actions left this week.';
  const p = g.provinces[b.provinceId];
  const needMen = () => (b.soldiers <= 0 ? 'Your band has no fighting men.' : null);
  switch (a.type) {
    case 'move':
      return isAdjacent(b.provinceId, a.to) ? null : 'Too far: you can only move to a neighbouring province.';
    case 'recruit':
      if (rebelRecruitable(g, p) <= 0) return 'Nobody here is willing to join.';
      return g.rebellion.coin < 3 ? 'Not enough coin.' : null;
    case 'agitate':
      return null;
    case 'raidCountryside':
      return p.controller === 'rebel' ? 'You will not plunder your own people.' : needMen();
    case 'raidSettlement':
      return p.controller === 'rebel' ? 'You hold this settlement.' : needMen();
    case 'attack':
      return p.controller === 'rebel' && !divisionsIn(g, p.id, 'crown').some((d) => d.soldiers > 0) ? 'No enemy here.' : needMen();
    case 'ambush': {
      const t = g.divisions.find((d) => d.id === a.targetId);
      if (!t || t.side !== 'crown') return 'Target not found.';
      if (t.command === 'garrison' || t.task.type === 'home') return 'Only marching armies can be ambushed.';
      if (t.provinceId !== b.provinceId && !isAdjacent(t.provinceId, b.provinceId)) return 'Target is too far away.';
      return needMen();
    }
    case 'hide':
    case 'lieInWait':
    case 'rest':
      return a.type === 'lieInWait' ? needMen() : null;
    case 'detach':
      if (p.controller !== 'rebel') return 'You can only garrison a province you hold.';
      return a.count >= 1 && a.count < b.soldiers ? null : 'Invalid number of men.';
    case 'absorb': {
      const t = g.divisions.find((d) => d.id === a.divisionId);
      if (t && t.id === g.rebellion.bandId) return "The leader's band cannot be absorbed.";
      return t && t.side === 'rebel' && t.provinceId === b.provinceId && t.id !== b.id ? null : 'No such unit here.';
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

function crownDefenders(g: GameState, pid: number): Division[] {
  return divisionsIn(g, pid, 'crown').filter((d) => d.soldiers > 0);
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
      const q = g.provinces[a.to];
      const msg = `${The(b.name)} marched to ${q.name}.`;
      log(g, msg);
      return { ok: true, message: msg };
    }
    case 'recruit': {
      const n = recruitRebels(g, b, p);
      addAlert(g, p.controller === 'rebel' ? B.alertRecruit / 2 : B.alertRecruit);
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
      r.renown += 2;
      const msg = `Your words spread through ${p.name}. Sympathy +${gain.toFixed(1)}.`;
      log(g, msg, 'good');
      return { ok: true, message: msg };
    }
    case 'raidCountryside': {
      const got = loot(p.ruralPop * p.ruralProsperity * 0.025);
      const slain = Math.floor(p.ruralPop * 0.002);
      p.ruralPop -= slain;
      g.dead += slain;
      p.ruralProsperity = Math.max(0.1, p.ruralProsperity - 0.1);
      p.sympathy = clamp(p.sympathy - (foragers ? 3 : 7), 0, 100);
      addAlert(g, B.alertRaid);
      b.loud = true;
      r.renown += 3;
      const msg = `Raided the farms of ${p.name} for ${fmt(got)} coin. The locals will not forget it.`;
      log(g, msg, 'good');
      return { ok: true, message: msg };
    }
    case 'raidSettlement': {
      const defenders = crownDefenders(g, p.id).filter((d) => d.command === 'garrison');
      b.loud = true;
      addAlert(g, B.alertRaid);
      let battleId: number | undefined;
      if (defenders.length) {
        const rep = engage(g, [b], defenders, p.id, { ambush: true, maxRounds: 3, title: `Raid on ${p.settlement.name}` });
        battleId = rep.id;
        if (['repulsed', 'defeat', 'rout'].includes(rep.outcome)) return { ok: true, message: `The raid on ${p.settlement.name} was beaten off.`, battleId };
      }
      const got = loot(p.settlement.pop * p.settlement.prosperity * 0.04);
      p.settlement.prosperity = Math.max(0.1, p.settlement.prosperity - 0.08);
      p.sympathy = clamp(p.sympathy - (foragers ? 2 : 4), 0, 100);
      r.renown += 5;
      const msg = `Raided ${p.settlement.name} and carried off ${fmt(got)} coin.`;
      log(g, msg, 'good');
      return { ok: true, message: msg, battleId };
    }
    case 'attack': {
      const defenders = crownDefenders(g, p.id);
      addAlert(g, B.alertAttack);
      b.loud = true;
      if (!defenders.length) {
        if (p.controller !== 'rebel') {
          p.controller = 'rebel';
          r.stats.provincesTaken++;
          r.renown += 20;
          addAlert(g, B.alertProvinceTaken);
          log(g, `${p.settlement.name} opened its gates. ${p.name} is yours.`, 'good');
        }
        return { ok: true, message: `${p.name} taken without a fight.` };
      }
      const siege = p.settlement.walls > 0 && defenders.some((d) => d.command === 'garrison');
      const rep = engage(g, [b], defenders, p.id, { siege, capture: true, title: siege ? `Assault on ${p.settlement.name}` : `Battle of ${p.name}` });
      return { ok: true, message: rep.title, battleId: rep.id };
    }
    case 'ambush': {
      const t = g.divisions.find((d) => d.id === a.targetId)!;
      if (t.provinceId !== b.provinceId) b.provinceId = t.provinceId;
      // A hunting army that knows where you are is hard to surprise.
      const wary = t.task.type === 'hunt' && g.intel.sightings[b.id]?.provinceId === b.provinceId;
      const scouts = hasPerk(g, 'scouts') ? 0.6 : 1;
      const spotted = rng.chance((wary ? 0.45 : 0.15) * scouts * (1 - 0.12 * (g.upgrades.shadows ?? 0)));
      b.loud = true;
      addAlert(g, B.alertAttack);
      const rep = engage(g, [b], [t], t.provinceId, { ambush: !spotted, title: spotted ? `Failed ambush at ${g.provinces[t.provinceId].name}` : `Ambush at ${g.provinces[t.provinceId].name}` });
      return { ok: true, message: spotted ? 'They spotted you: it became an open fight.' : 'The ambush was sprung.', battleId: rep.id };
    }
    case 'hide':
      b.stance = 'hidden';
      b.morale = clamp(b.morale + 4, 0, 100);
      addAlert(g, -1);
      log(g, `${The(b.name)} went to ground in ${p.name}.`);
      return { ok: true, message: 'You lie low. Harder to find this week.' };
    case 'lieInWait':
      b.stance = 'ambush';
      log(g, `${The(b.name)} lies in wait in ${p.name}.`);
      return { ok: true, message: 'Any enemy column entering this province this week will be ambushed.' };
    case 'rest': {
      const healed = Math.round(b.wounded * 0.3);
      b.wounded -= healed;
      b.soldiers += healed;
      b.morale = clamp(b.morale + 15, 0, 100);
      return { ok: true, message: `The band rests. ${healed} wounded return to the ranks.` };
    }
    case 'detach': {
      let gar = divisionsIn(g, p.id, 'rebel').find((d) => d.kind === 'rebelGarrison');
      if (!gar) {
        gar = { id: g.nextDivisionId++, name: `${p.settlement.name} Free Guard`, side: 'rebel', command: 'rebel', kind: 'rebelGarrison', stateId: null, homeProvinceId: p.id, provinceId: p.id, soldiers: 0, wounded: 0, xp: b.xp, morale: b.morale, targetStrength: a.count, task: { type: 'home' } };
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
      const nb: Division = { id: g.nextDivisionId++, name, side: 'rebel', command: 'rebel', kind: 'rebelBand', stateId: null, homeProvinceId: p.id, provinceId: p.id, soldiers: 0, wounded: 0, xp: b.xp, morale: b.morale, targetStrength: a.count, task: { type: 'home' }, stance: 'none', loud: false };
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

export { retreat };
