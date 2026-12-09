import { B } from './balance';
import { crownRecruit, transferSoldiers } from './recruitment';
import type { Division, GameState, Terrain } from './types';
import { band, clamp, distance, divisionsIn, log, path, rngOf } from './util';
import { endRun, engage } from './war';
import { payer } from './economy';

const HIDE_TERRAIN: Record<Terrain, number> = { plains: 1, forest: 0.75, hills: 0.85, marsh: 0.75 };

const isField = (d: Division) => d.side === 'crown' && (d.kind === 'stateDivision' || d.kind === 'royalElite');
const strength = (ds: Division[]) => ds.reduce((a, d) => a + d.soldiers, 0);

/** Informants, patrols and loose tongues: does the Crown know where the rebel leader is? */
export function updateIntel(g: GameState): void {
  const rng = rngOf(g);
  const b = band(g);
  if (!b) return;
  const p = g.provinces[b.provinceId];
  if (g.rebellion.loudThisTurn) {
    g.intel.knownProvinceId = b.provinceId;
    g.intel.knownAge = 0;
    return;
  }
  const sizeFactor = clamp(0.6 + b.soldiers / 400, 0.6, 2.5);
  const chance =
    (B.baseDetect + g.kingdom.alert * B.detectPerAlert) *
    (1 - p.sympathy / 140) *
    (g.rebellion.stance === 'hidden' ? B.hiddenDetectFactor : 1) *
    (1 - 0.12 * (g.upgrades.shadows ?? 0)) *
    HIDE_TERRAIN[p.terrain] *
    sizeFactor *
    (p.controller === 'rebel' ? 1.3 : 1);
  if (rng.chance(chance)) {
    g.intel.knownProvinceId = b.provinceId;
    g.intel.knownAge = 0;
  } else if (g.intel.knownProvinceId !== null) {
    g.intel.knownAge++;
    if (g.intel.knownAge > 4) g.intel.knownProvinceId = null;
  }
}

/** Divisions a commander may send out. Governors keep one division at their seat when they can. */
function available(g: GameState, filter: (d: Division) => boolean): Division[] {
  const free = g.divisions.filter((d) => isField(d) && d.task.type === 'home' && d.soldiers >= d.targetStrength * 0.45 && d.provinceId === d.homeProvinceId && filter(d));
  return free.filter((d) => {
    if (d.kind !== 'stateDivision') return true;
    const st = g.states[d.stateId!];
    const atSeat = g.divisions.filter((x) => x.kind === 'stateDivision' && x.stateId === d.stateId && x.provinceId === st.seatProvinceId && x.task.type === 'home');
    return !(atSeat.length === 1 && atSeat[0].id === d.id && g.divisions.filter((x) => x.kind === 'stateDivision' && x.stateId === d.stateId).length > 1);
  });
}

function dispatch(g: GameState, target: number, required: number, assigned: Division[], task: 'hunt' | 'retake'): void {
  let have = strength(assigned);
  if (have >= required) return;
  const alert = g.kingdom.alert;
  const targetState = g.provinces[target].stateId;
  const pools: ((d: Division) => boolean)[] = [];
  if (alert >= B.huntLocal || task === 'retake') pools.push((d) => d.kind === 'stateDivision' && d.stateId === targetState);
  if (alert >= B.huntRegional) pools.push((d) => d.kind === 'stateDivision' && distance(d.provinceId, target) <= 4);
  if (alert >= B.huntRoyal || (task === 'retake' && distance(g.kingdom.capitalProvinceId, target) <= 2)) pools.push((d) => d.kind === 'royalElite');
  for (const pool of pools) {
    const cands = available(g, pool).sort((a, b) => distance(a.provinceId, target) - distance(b.provinceId, target));
    for (const d of cands) {
      if (have >= required) return;
      d.task = task === 'hunt' ? { type: 'hunt', targetProvinceId: target, searchTurns: 0 } : { type: 'retake', targetProvinceId: target };
      have += d.soldiers;
      const st = d.stateId !== null ? g.states[d.stateId] : null;
      log(g, `${d.name} marches on ${g.provinces[target].name}${st && d.kind === 'stateDivision' ? ` by order of ${st.governor}` : d.kind === 'royalElite' ? ` by order of ${g.kingdom.king}` : ''}.`, 'bad');
    }
  }
}

export function assignTasks(g: GameState): void {
  const rng = rngOf(g);
  const b = band(g);
  // Retake rebel-held provinces.
  for (const p of g.provinces.filter((q) => q.controller === 'rebel')) {
    const rebels = strength(divisionsIn(g, p.id, 'rebel'));
    const assigned = g.divisions.filter((d) => d.task.type === 'retake' && d.task.targetProvinceId === p.id);
    const required = Math.max(200, rebels * (1.8 + 0.4 * p.settlement.walls) * rng.range(0.85, 1.2));
    dispatch(g, p.id, required, assigned, 'retake');
  }
  // Hunt the leader.
  const known = g.intel.knownProvinceId;
  if (b && known !== null && g.kingdom.alert >= B.huntLocal) {
    const hunters = g.divisions.filter((d) => d.task.type === 'hunt');
    for (const h of hunters) if (h.task.type === 'hunt' && h.task.targetProvinceId !== known) h.task = { type: 'hunt', targetProvinceId: known, searchTurns: 0 };
    const estimate = b.soldiers * rng.range(0.8, 1.25);
    dispatch(g, known, Math.max(150, estimate * 1.7), hunters, 'hunt');
  }
  // Give up stale hunts, send battered units home.
  for (const d of g.divisions) {
    if (d.side !== 'crown') continue;
    if (d.task.type === 'hunt' && (g.intel.knownProvinceId === null || g.kingdom.alert < B.huntLocal * 0.5) && d.task.searchTurns >= 2) d.task = { type: 'return' };
    if ((d.task.type === 'hunt' || d.task.type === 'retake') && d.soldiers < d.targetStrength * 0.3) d.task = { type: 'return' };
    if (d.task.type === 'retake' && g.provinces[d.task.targetProvinceId].controller === 'crown') d.task = { type: 'return' };
  }
}

/** Crown armies march one province per week and fight what they find. */
export function moveAndFight(g: GameState): void {
  const rng = rngOf(g);
  const entered = new Set<number>();
  for (const d of g.divisions) {
    if (d.side !== 'crown' || d.task.type === 'home') continue;
    const dest = d.task.type === 'return' ? d.homeProvinceId : d.task.targetProvinceId;
    if (d.provinceId === dest) {
      if (d.task.type === 'return') d.task = { type: 'home' };
      continue;
    }
    const route = path(d.provinceId, dest);
    if (route.length) {
      d.provinceId = route[0];
      entered.add(d.id);
    }
  }

  // Rebels lying in wait spring their trap on anything that walks in.
  const b = band(g);
  if (b && g.rebellion.stance === 'ambush' && b.soldiers > 0) {
    const victims = g.divisions.filter((d) => entered.has(d.id) && d.provinceId === b.provinceId && d.soldiers > 0);
    if (victims.length) {
      const target = victims.sort((x, y) => x.soldiers - y.soldiers)[0];
      g.rebellion.stance = 'none';
      engage(g, [b], [target], b.provinceId, { ambush: true, title: `Ambush at ${g.provinces[b.provinceId].name}` });
    }
  }
  if (g.status !== 'playing') return;

  // Resolve arrivals province by province.
  const provinces = new Set(g.divisions.filter((d) => d.side === 'crown' && (d.task.type === 'hunt' || d.task.type === 'retake')).map((d) => d.provinceId));
  for (const pid of provinces) {
    if (g.status !== 'playing') return;
    const p = g.provinces[pid];
    const crown = divisionsIn(g, pid, 'crown').filter((d) => d.soldiers > 0 && ((d.task.type === 'hunt' || d.task.type === 'retake') && d.task.targetProvinceId === pid));
    if (!crown.length) continue;
    const rebels = divisionsIn(g, pid, 'rebel');
    const bandHere = b && b.provinceId === pid;

    const retaking = crown.some((d) => d.task.type === 'retake');
    if (retaking && p.controller === 'rebel') {
      const defenders = rebels.filter((d) => d.soldiers > 0);
      if (!defenders.length) {
        p.controller = 'crown';
        log(g, `${crown[0].name} reoccupied ${p.name} unopposed.`, 'bad');
        continue;
      }
      const garrisoned = defenders.some((d) => d.kind === 'rebelGarrison');
      engage(g, crown, defenders, pid, { siege: garrisoned, title: garrisoned ? `Siege of ${p.settlement.name}` : `Battle of ${p.name}` });
      continue;
    }
    if (!bandHere || !b) {
      for (const d of crown) if (d.task.type === 'hunt') d.task.searchTurns++;
      continue;
    }
    // Searching for the band.
    let find = (0.45 + g.kingdom.alert / 250) * HIDE_TERRAIN[p.terrain] * (1 - 0.1 * (g.upgrades.shadows ?? 0)) * (1 - p.sympathy / 200);
    if (g.rebellion.stance === 'hidden') find *= 0.45;
    if (g.rebellion.loudThisTurn) find = Math.min(0.95, find + 0.35);
    if (!rng.chance(find)) {
      for (const d of crown) if (d.task.type === 'hunt') d.task.searchTurns++;
      log(g, `${crown[0].name} searched ${p.name} but found no trace of the rebels.`, 'info');
      continue;
    }
    if (b.soldiers <= 0) {
      if (rng.chance(0.65)) endRun(g, `${g.rebellion.leader}, without an army, was found and captured in ${p.name}.`);
      else log(g, `Soldiers nearly caught ${g.rebellion.leader} in ${p.name}.`, 'bad');
      continue;
    }
    engage(g, crown, rebels.filter((d) => d.soldiers > 0), pid, { title: `Battle of ${p.name}` });
  }
}

/** Governors and the King refill their ranks, shift men between units and raise levies. */
export function replenish(g: GameState): void {
  const treasuries = new Map<number | 'crown', { value: number }>();
  treasuries.set('crown', { value: g.kingdom.treasury });
  g.states.forEach((s) => treasuries.set(s.id, { value: s.treasury }));

  for (const d of g.divisions) {
    if (d.side !== 'crown' || d.provinceId !== d.homeProvinceId || d.task.type !== 'home') continue;
    const who = payer(d) as number | 'crown';
    crownRecruit(g, d, treasuries.get(who)!);
  }
  // Reinforce badly depleted garrisons from a healthy division in the same place.
  for (const gar of g.divisions.filter((d) => d.side === 'crown' && d.command === 'garrison' && d.soldiers < d.targetStrength * 0.5)) {
    const donor = g.divisions.find((d) => d.side === 'crown' && d.kind === 'stateDivision' && d.provinceId === gar.provinceId && d.task.type === 'home' && d.soldiers > d.targetStrength * 0.9);
    if (donor) {
      const n = transferSoldiers(donor, gar, Math.min(gar.targetStrength * 0.5 - gar.soldiers, donor.soldiers * 0.2));
      if (n > 0) log(g, `${donor.name} sent ${n} men to reinforce the ${gar.name}.`);
    }
  }
  // Governors raise a new levy if they have lost most of their divisions.
  for (const st of g.states) {
    if (st.id === 0) continue;
    const t = treasuries.get(st.id)!;
    const divs = g.divisions.filter((d) => d.kind === 'stateDivision' && d.stateId === st.id);
    if (divs.length < 2 && t.value > 5000 && g.provinces[st.seatProvinceId].controller === 'crown') {
      const seat = g.provinces[st.seatProvinceId];
      const raised = Math.min(400, Math.floor(seat.settlement.pop * 0.01));
      seat.settlement.pop -= raised;
      t.value -= raised * B.crownRecruitCost;
      const name = `${st.name} Levy of Week ${g.turn}`;
      g.divisions.push({ id: g.nextDivisionId++, name, side: 'crown', command: 'state', kind: 'stateDivision', stateId: st.id, homeProvinceId: seat.id, provinceId: seat.id, soldiers: raised, wounded: 0, xp: 0, morale: 65, targetStrength: 1200, task: { type: 'home' } });
      log(g, `${st.governor} raised the ${name}.`, 'bad');
    }
  }
  g.kingdom.treasury = treasuries.get('crown')!.value;
  g.states.forEach((s) => (s.treasury = treasuries.get(s.id)!.value));
}

/** Healing, rest and the slow return of order. */
export function recover(g: GameState): void {
  for (const d of g.divisions) {
    const back = Math.round(d.wounded * B.woundedRecover);
    const die = Math.round(d.wounded * B.woundedDie);
    d.wounded -= back + die;
    d.soldiers += back;
    g.dead += die;
    const resting = d.task.type === 'home' || (d.side === 'rebel' && d.id !== g.rebellion.bandId);
    d.morale = clamp(d.morale + (resting ? 7 : 3), 0, resting ? 85 : 75);
  }
  for (const p of g.provinces) {
    p.rebelFatigue = Math.max(0, p.rebelFatigue - B.fatigueDecay);
    p.crownFatigue = Math.max(0, p.crownFatigue - B.fatigueDecay);
    if (p.controller === 'rebel') p.sympathy = clamp(p.sympathy + 0.6, 0, 100);
    else p.sympathy = clamp(p.sympathy - p.sympathy * 0.008, 0, 100);
  }
}

export function crownTurn(g: GameState): void {
  updateIntel(g);
  assignTasks(g);
  moveAndFight(g);
  if (g.status !== 'playing') return;
  replenish(g);
}
