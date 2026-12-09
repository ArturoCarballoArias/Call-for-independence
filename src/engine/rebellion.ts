import { B } from './balance';
import { rebelRecruitable, recruitRebels, transferSoldiers } from './recruitment';
import type { Division, GameState } from './types';
import { addAlert, band, clamp, divisionsIn, fmt, isAdjacent, log, neighborsOf, rngOf } from './util';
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
  | { type: 'absorb'; divisionId: number };

export interface ActionResult {
  ok: boolean;
  message: string;
  battleId?: number;
}

const FREE: RebelAction['type'][] = ['detach', 'absorb'];

/** Why an action is not possible right now (null if it is). */
export function blocked(g: GameState, a: RebelAction): string | null {
  if (g.status !== 'playing') return 'The rebellion is over.';
  const b = band(g);
  if (!b) return 'No band.';
  if (!FREE.includes(a.type) && g.rebellion.actionsLeft <= 0) return 'No actions left this week.';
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
      return t && t.side === 'rebel' && t.provinceId === b.provinceId && t.id !== b.id ? null : 'No such garrison here.';
    }
  }
}

function crownDefenders(g: GameState, pid: number): Division[] {
  return divisionsIn(g, pid, 'crown').filter((d) => d.soldiers > 0);
}

export function perform(g: GameState, a: RebelAction): ActionResult {
  const why = blocked(g, a);
  if (why) return { ok: false, message: why };
  const rng = rngOf(g);
  const b = band(g)!;
  const r = g.rebellion;
  if (!FREE.includes(a.type)) {
    r.actionsLeft--;
    if (a.type !== 'hide' && a.type !== 'lieInWait') r.stance = 'none';
  }
  const p = g.provinces[b.provinceId];
  const loot = (amount: number) => {
    const carry = b.soldiers * 5 + 25;
    const got = Math.round(Math.min(amount, carry) * rng.range(0.8, 1.1));
    r.coin += got;
    return got;
  };

  switch (a.type) {
    case 'move': {
      b.provinceId = a.to;
      const q = g.provinces[a.to];
      const msg = `The band marched to ${q.name}.`;
      log(g, msg);
      return { ok: true, message: msg };
    }
    case 'recruit': {
      const n = recruitRebels(g, b, p);
      addAlert(g, p.controller === 'rebel' ? B.alertRecruit / 2 : B.alertRecruit);
      if (rng.chance(0.35)) r.loudThisTurn = true;
      const msg = n > 0 ? `${n} men from ${p.name} took up arms.` : 'No one answered the call.';
      log(g, msg, n > 0 ? 'good' : 'info');
      return { ok: true, message: msg };
    }
    case 'agitate': {
      const gain = rng.range(6, 10) * (1 + 0.25 * (g.upgrades.agitator ?? 0)) * (1 - p.sympathy / 120);
      p.sympathy = clamp(p.sympathy + gain, 0, 100);
      for (const n of neighborsOf(p.id)) g.provinces[n].sympathy = clamp(g.provinces[n].sympathy + gain * 0.15, 0, 100);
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
      p.sympathy = clamp(p.sympathy - 7, 0, 100);
      addAlert(g, B.alertRaid);
      r.loudThisTurn = true;
      r.renown += 3;
      const msg = `Raided the farms of ${p.name} for ${fmt(got)} coin. The locals will not forget it.`;
      log(g, msg, 'good');
      return { ok: true, message: msg };
    }
    case 'raidSettlement': {
      const defenders = crownDefenders(g, p.id).filter((d) => d.command === 'garrison');
      r.loudThisTurn = true;
      addAlert(g, B.alertRaid);
      let battleId: number | undefined;
      if (defenders.length) {
        const rep = engage(g, [b], defenders, p.id, { ambush: true, maxRounds: 3, title: `Raid on ${p.settlement.name}` });
        battleId = rep.id;
        if (['repulsed', 'defeat', 'rout'].includes(rep.outcome)) return { ok: true, message: `The raid on ${p.settlement.name} was beaten off.`, battleId };
      }
      const got = loot(p.settlement.pop * p.settlement.prosperity * 0.04);
      p.settlement.prosperity = Math.max(0.1, p.settlement.prosperity - 0.08);
      p.sympathy = clamp(p.sympathy - 4, 0, 100);
      r.renown += 5;
      const msg = `Raided ${p.settlement.name} and carried off ${fmt(got)} coin.`;
      log(g, msg, 'good');
      return { ok: true, message: msg, battleId };
    }
    case 'attack': {
      const defenders = crownDefenders(g, p.id);
      addAlert(g, B.alertAttack);
      r.loudThisTurn = true;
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
      const wary = t.task.type === 'hunt' && g.intel.knownProvinceId === b.provinceId;
      const spotted = rng.chance((wary ? 0.45 : 0.15) * (1 - 0.12 * (g.upgrades.shadows ?? 0)));
      r.loudThisTurn = true;
      addAlert(g, B.alertAttack);
      const rep = engage(g, [b], [t], t.provinceId, { ambush: !spotted, title: spotted ? `Failed ambush at ${g.provinces[t.provinceId].name}` : `Ambush at ${g.provinces[t.provinceId].name}` });
      return { ok: true, message: spotted ? 'They spotted you: it became an open fight.' : 'The ambush was sprung.', battleId: rep.id };
    }
    case 'hide':
      r.stance = 'hidden';
      b.morale = clamp(b.morale + 4, 0, 100);
      addAlert(g, -1);
      log(g, `The band went to ground in ${p.name}.`);
      return { ok: true, message: 'You lie low. Harder to find this week.' };
    case 'lieInWait':
      r.stance = 'ambush';
      log(g, `The band lies in wait in ${p.name}.`);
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
      const msg = `${n} men of the ${t.name} joined the band.`;
      log(g, msg);
      return { ok: true, message: msg };
    }
  }
}

export { retreat };
