import { B } from './balance';
import { crownRecruit, transferSoldiers } from './recruitment';
import { powerOf } from './experience';
import { moraleRecovery, weeklyWounds } from './outlook';
import type { Division, GameState, PendingAttack, Place, Province, Terrain } from './types';
import { clamp, distance, divisionsAt, divisionsIn, hasPerk, isAdjacent, isExposed, log, neighborsOf, path, rebelBands, rngOf, the, The } from './util';
import { endRun, engage } from './war';
import { payer } from './economy';

const HIDE_TERRAIN: Record<Terrain, number> = { plains: 1, forest: 0.75, hills: 0.85, marsh: 0.75 };

/** The price on the leader's head: detection and searches get easier the longer a run lasts. */
export function bounty(g: GameState): number {
  return 1 + Math.min(B.bountyMax, g.turn * B.bountyPerWeek);
}

const isField = (d: Division) => d.side === 'crown' && (d.kind === 'stateDivision' || d.kind === 'royalElite');
const strength = (ds: Division[]) => ds.reduce((a, d) => a + d.soldiers, 0);


/** Informants, patrols and loose tongues: does the Crown know where each rebel band is? */
export function updateIntel(g: GameState): void {
  const rng = rngOf(g);
  const bands = rebelBands(g);
  for (const id of Object.keys(g.intel.sightings).map(Number)) if (!bands.some((b) => b.id === id)) delete g.intel.sightings[id];
  for (const b of bands) {
    const p = g.provinces[b.provinceId];
    // An exposed band is common knowledge, and news of a raid or a battle travels fast.
    if (isExposed(b) || b.loud) {
      g.intel.sightings[b.id] = { provinceId: b.provinceId, age: 0 };
      continue;
    }
    const sizeFactor = clamp(0.6 + b.soldiers / 400, 0.6, 2.5);
    const leaderFactor = b.id === g.rebellion.bandId ? 1 : 0.8;
    const chance =
      (B.baseDetect + g.kingdom.alert * B.detectPerAlert) *
      (1 - p.sympathy / 140) *
      (b.stance === 'hidden' ? B.hiddenDetectFactor : 1) *
      (1 - 0.12 * (g.upgrades.shadows ?? 0)) *
      HIDE_TERRAIN[p.terrain] *
      sizeFactor *
      leaderFactor *
      (p.controller === 'rebel' ? 1.3 : 1) *
      // Talk travels: the more attention a band has drawn, the likelier an informer.
      (0.5 + (b.exposure ?? 0) / 60) *
      bounty(g);
    const known = g.intel.sightings[b.id];
    if (rng.chance(chance)) g.intel.sightings[b.id] = { provinceId: b.provinceId, age: 0 };
    else if (known) {
      known.age++;
      if (known.age > 4) delete g.intel.sightings[b.id];
    }
  }
}

/** Chance hunters who missed a band pick up its trail into province `q`, where it now is. */
export function trackChance(g: GameState, b: Division, q: Province): number {
  return B.trackChance * HIDE_TERRAIN[q.terrain] * (1 - q.sympathy / 150) * (1 - 0.1 * (g.upgrades.shadows ?? 0)) * (b.stance === 'hidden' ? 0.6 : 1);
}

/** Chance Crown searchers in a band's province find it this week. */
export function findChance(g: GameState, b: Division, wanted: boolean): number {
  if (isExposed(b)) return 1;
  const p = g.provinces[b.provinceId];
  let find = (0.45 + g.kingdom.alert / 250) * Math.sqrt(bounty(g)) * HIDE_TERRAIN[p.terrain] * (1 - 0.1 * (g.upgrades.shadows ?? 0)) * (1 - p.sympathy / 200);
  if (!wanted) find *= 0.6;
  if (b.stance === 'hidden') find *= 0.45;
  if (b.loud) find = Math.min(0.95, find + 0.35);
  return find;
}

/** Divisions a commander may send out. Governors keep one division at their seat when they can. */
function available(g: GameState, filter: (d: Division) => boolean): Division[] {
  const free = g.divisions.filter((d) => isField(d) && d.fortified === undefined && d.task.type === 'home' && d.soldiers >= d.targetStrength * 0.45 && d.provinceId === d.homeProvinceId && filter(d));
  return free.filter((d) => {
    if (d.kind !== 'stateDivision') return true;
    const st = g.states[d.stateId!];
    const atSeat = g.divisions.filter((x) => x.kind === 'stateDivision' && x.stateId === d.stateId && x.provinceId === st.seatProvinceId && x.task.type === 'home');
    return !(atSeat.length === 1 && atSeat[0].id === d.id && g.divisions.filter((x) => x.kind === 'stateDivision' && x.stateId === d.stateId).length > 1);
  });
}

function dispatch(g: GameState, target: number, required: number, assigned: Division[], task: 'hunt' | 'retake', bandId = -1): void {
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
      d.task = task === 'hunt' ? { type: 'hunt', bandId, targetProvinceId: target, searchTurns: 0 } : { type: 'retake', targetProvinceId: target };
      have += d.soldiers;
      const st = d.stateId !== null ? g.states[d.stateId] : null;
      log(g, `${d.name} marches on ${g.provinces[target].name}${st && d.kind === 'stateDivision' ? ` by order of ${st.governor}` : d.kind === 'royalElite' ? ` by order of ${g.kingdom.king}` : ''}.`, 'bad');
    }
  }
}

export function assignTasks(g: GameState): void {
  const rng = rngOf(g);
  // Retake rebel-held provinces.
  for (const p of g.provinces.filter((q) => q.controller === 'rebel')) {
    const rebels = strength(divisionsIn(g, p.id, 'rebel'));
    const assigned = g.divisions.filter((d) => d.task.type === 'retake' && d.task.targetProvinceId === p.id);
    const required = Math.max(200, rebels * (1.8 + 0.4 * p.settlement.walls) * rng.range(0.85, 1.2));
    dispatch(g, p.id, required, assigned, 'retake');
  }
  // Hunt every band the Crown has eyes on, the leader's first.
  if (g.kingdom.alert >= B.huntLocal) {
    for (const b of rebelBands(g)) {
      const seen = g.intel.sightings[b.id];
      if (!seen) continue;
      const hunters = g.divisions.filter((d) => d.task.type === 'hunt' && d.task.bandId === b.id);
      // Columns already closing off a neighbouring province hold their place in the cordon.
      for (const h of hunters) if (h.task.type === 'hunt' && h.task.targetProvinceId !== seen.provinceId && !isAdjacent(h.task.targetProvinceId, seen.provinceId)) h.task = { type: 'hunt', bandId: b.id, targetProvinceId: seen.provinceId, searchTurns: 0 };
      const centre = hunters.filter((d) => d.task.type === 'hunt' && d.task.targetProvinceId === seen.provinceId);
      const estimate = b.soldiers * rng.range(0.8, 1.25);
      dispatch(g, seen.provinceId, Math.max(150, estimate * 1.7), centre, 'hunt', b.id);
      // A cordon: once the alarm is regional, columns also close off the provinces around the sighting.
      const ring = g.kingdom.alert >= B.huntRoyal ? B.cordonRoyal : g.kingdom.alert >= B.huntRegional ? B.cordonRegional : 0;
      if (ring > 0) {
        const around = rng.shuffle(neighborsOf(seen.provinceId).filter((n) => g.provinces[n].controller === 'crown')).slice(0, ring);
        for (const n of around) {
          const there = g.divisions.filter((d) => d.task.type === 'hunt' && d.task.bandId === b.id && d.task.targetProvinceId === n);
          dispatch(g, n, Math.max(150, estimate * 1.2), there, 'hunt', b.id);
        }
      }
    }
  }
  // Give up stale hunts, send battered units home.
  const bandIds = new Set(rebelBands(g).map((b) => b.id));
  for (const d of g.divisions) {
    if (d.side !== 'crown') continue;
    if (d.task.type === 'hunt') {
      const gone = !bandIds.has(d.task.bandId);
      const lost = !g.intel.sightings[d.task.bandId] || g.kingdom.alert < B.huntLocal * 0.5;
      if (gone || (lost && d.task.searchTurns >= 2)) d.task = { type: 'return' };
    }
    if ((d.task.type === 'hunt' || d.task.type === 'retake') && d.soldiers < d.targetStrength * 0.3) d.task = { type: 'return' };
    if (d.task.type === 'retake' && g.provinces[d.task.targetProvinceId].controller === 'crown') d.task = { type: 'return' };
  }
}

/** Crown armies march one province per week. They attack only bands that are exposed or that they find; the player answers each attack. */
export function moveAndFight(g: GameState): void {
  const rng = rngOf(g);
  const entered = new Set<number>();
  for (const d of g.divisions) {
    if (d.side !== 'crown' || d.task.type === 'home') continue;
    const dest = d.task.type === 'return' ? d.homeProvinceId : d.task.targetProvinceId;
    if (d.provinceId === dest) {
      if (d.task.type === 'return') {
        d.task = { type: 'home' };
        d.location = 'settlement';
      }
      continue;
    }
    const route = path(d.provinceId, dest);
    if (route.length) {
      d.provinceId = route[0];
      d.location = 'outskirts';
      entered.add(d.id);
    }
  }

  // Rebels lying in wait spring their trap on anything that walks in.
  for (const b of rebelBands(g)) {
    if (b.stance !== 'ambush' || b.soldiers <= 0 || b.location !== 'outskirts' || g.status !== 'playing') continue;
    const victims = g.divisions.filter((d) => entered.has(d.id) && d.provinceId === b.provinceId && d.soldiers > 0);
    if (!victims.length) continue;
    const target = victims.sort((x, y) => x.soldiers - y.soldiers)[0];
    b.stance = 'none';
    engage(g, [b], [target], b.provinceId, { ambush: true, title: `Ambush at ${g.provinces[b.provinceId].name}` });
  }
  if (g.status !== 'playing') return;

  const busy = new Set<number>();
  const underAttack = new Set(g.pendingAttacks.map((a) => a.bandId));
  const queue = (b: Division, attackers: Division[], location: Place, siege: boolean, sally: boolean, reason: PendingAttack['reason'], fromProvinceId?: number) => {
    for (const a of attackers) {
      a.location = location;
      busy.add(a.id);
    }
    underAttack.add(b.id);
    g.pendingAttacks.push({ id: g.nextAttackId++, provinceId: b.provinceId, location, attackerIds: attackers.map((a) => a.id), bandId: b.id, siege, sally, reason, fromProvinceId, ...(b.freshWin ? { escape: 'open' as const } : {}) });
    delete b.freshWin;
    const p = g.provinces[b.provinceId];
    const who = attackers.length === 1 ? The(attackers[0].name) : `${The(attackers[0].name)} and ${attackers.length - 1} more`;
    log(g, `${who} ${sally ? `sallied out of ${p.settlement.name} and ` : ''}moved against ${the(b.name)} in ${p.name}.`, 'bad');
  };

  // Resolve arrivals province by province.
  const provinces = new Set(g.divisions.filter((d) => d.side === 'crown' && (d.task.type === 'hunt' || d.task.type === 'retake')).map((d) => d.provinceId));
  for (const pid of provinces) {
    if (g.status !== 'playing') return;
    const p = g.provinces[pid];
    const crown = divisionsIn(g, pid, 'crown').filter((d) => d.soldiers > 0 && (d.task.type === 'hunt' || d.task.type === 'retake') && d.task.targetProvinceId === pid);
    if (!crown.length) continue;
    const rebels = divisionsIn(g, pid, 'rebel');

    const retaking = crown.some((d) => d.task.type === 'retake');
    if (retaking && p.controller === 'rebel') {
      const defenders = rebels.filter((d) => d.soldiers > 0 && d.location === 'settlement');
      if (!defenders.length) {
        p.controller = 'crown';
        for (const d of crown) d.location = 'settlement';
        log(g, `${crown[0].name} reoccupied ${p.name} unopposed.`, 'bad');
        continue;
      }
      // A band inside the walls chooses whether to stand; a garrison alone simply fights.
      const inside = defenders.filter((d) => d.kind === 'rebelBand' && !underAttack.has(d.id)).sort((a, b) => (a.id === g.rebellion.bandId ? -1 : b.id === g.rebellion.bandId ? 1 : 0));
      if (inside.length) {
        queue(inside[0], crown, 'settlement', p.settlement.walls > 0, false, 'retake');
        continue;
      }
      const garrisoned = defenders.some((d) => d.kind === 'rebelGarrison');
      for (const d of crown) busy.add(d.id);
      engage(g, crown, defenders, pid, { siege: garrisoned, title: garrisoned ? `Siege of ${p.settlement.name}` : `Battle of ${p.name}` });
      continue;
    }
    // Search for the bands they were sent after, then any other band in the province.
    const wanted = new Set(crown.map((d) => (d.task.type === 'hunt' ? d.task.bandId : -1)));
    const bandsHere = rebels.filter((d) => d.kind === 'rebelBand' && !underAttack.has(d.id)).sort((a, b) => Number(wanted.has(b.id)) - Number(wanted.has(a.id)));
    let found: Division | null = null;
    for (const b of bandsHere) {
      if (rng.chance(findChance(g, b, wanted.has(b.id)))) {
        found = b;
        break;
      }
    }
    if (!found) {
      for (const d of crown) if (d.task.type === 'hunt') d.task.searchTurns++;
      if (bandsHere.length) log(g, `${crown[0].name} searched ${p.name} but found no trace of the rebels.`, 'info');
      // A band that just slipped away leaves tracks: the hunters may follow it into the next province.
      for (const id of wanted) {
        const b = g.divisions.find((d) => d.id === id);
        if (!b || b.provinceId === pid || distance(b.provinceId, pid) !== 1) continue;
        const q = g.provinces[b.provinceId];
        if (rng.chance(trackChance(g, b, q))) {
          g.intel.sightings[b.id] = { provinceId: b.provinceId, age: 0 };
          log(g, `${crown[0].name} picked up the rebels' trail toward ${q.name}.`, 'bad');
          // Riders on a fresh trail push on at once: a band always on the run is caught in the end.
          const pursuers = crown.filter((d) => !busy.has(d.id) && d.task.type === 'hunt');
          if (!pursuers.length || b.location !== 'outskirts' || underAttack.has(b.id)) continue;
          for (const d of pursuers) {
            d.provinceId = b.provinceId;
            d.location = 'outskirts';
            d.task = { type: 'hunt', bandId: b.id, targetProvinceId: b.provinceId, searchTurns: 0 };
          }
          if (rng.chance(findChance(g, b, true) * B.pursuitFind)) {
            b.exposure = 100;
            if (b.soldiers > 0) queue(b, pursuers, 'outskirts', false, false, 'trail', pid);
          }
        }
      }
      continue;
    }
    found.exposure = 100;
    const isLeader = found.id === g.rebellion.bandId;
    if (found.soldiers <= 0) {
      if (isLeader && rng.chance(0.65)) endRun(g, `${g.rebellion.leader}, without an army, was found and captured in ${p.name}.`);
      else if (isLeader) log(g, `Soldiers nearly caught ${g.rebellion.leader} in ${p.name}.`, 'bad');
      continue;
    }
    queue(found, crown, found.location, found.location === 'settlement' && p.controller === 'rebel' && p.settlement.walls > 0, false, 'search');
  }

  // Anyone nearby may fall on an exposed band if they judge themselves strong enough.
  for (const b of rebelBands(g)) {
    if (b.soldiers <= 0 || !isExposed(b) || underAttack.has(b.id)) continue;
    const p = g.provinces[b.provinceId];
    const ours = divisionsAt(g, p.id, b.location, 'rebel').filter((d) => d.soldiers > 0 && (d.id === b.id || d.kind === 'rebelGarrison'));
    const estimate = powerOf(ours) * rng.range(0.8, 1.25);
    const same = divisionsAt(g, p.id, b.location, 'crown').filter((d) => d.soldiers > 0 && !busy.has(d.id) && d.fortified === undefined);
    if (same.length && powerOf(same) >= estimate * B.attackRatio) {
      queue(b, same, b.location, false, false, 'exposed');
      continue;
    }
    // A garrison may leave its walls to crush a band camped outside, leaving the town thinly held.
    if (b.location === 'outskirts' && p.controller === 'crown') {
      const inside = divisionsAt(g, p.id, 'settlement', 'crown').filter((d) => d.soldiers > 0 && !busy.has(d.id) && d.task.type === 'home' && d.fortified === undefined);
      if (inside.length && powerOf([...inside, ...same]) >= estimate * B.sallyRatio) {
        for (const d of inside) d.task = { type: 'return' };
        queue(b, [...same, ...inside], 'outskirts', false, true, 'sally');
      }
    }
  }
}

/** Governors and the King refill their ranks, shift men between units and raise levies. */
export function replenish(g: GameState): void {
  const treasuries = new Map<number | 'crown', { value: number }>();
  treasuries.set('crown', { value: g.kingdom.treasury });
  g.states.forEach((s) => treasuries.set(s.id, { value: s.treasury }));

  for (const d of g.divisions) {
    if (d.side !== 'crown' || d.provinceId !== d.homeProvinceId || d.task.type !== 'home') continue;
    // Holed up in a stronghold, or with its stores burned: no new men get in.
    if (d.fortified !== undefined || d.unsupplied) continue;
    const who = payer(d) as number | 'crown';
    crownRecruit(g, d, treasuries.get(who)!);
  }
  // Reinforce badly depleted garrisons from a healthy division in the same place.
  for (const gar of g.divisions.filter((d) => d.side === 'crown' && d.command === 'garrison' && d.soldiers < d.targetStrength * 0.5)) {
    const donor = g.divisions.find((d) => d.side === 'crown' && d.kind === 'stateDivision' && d.provinceId === gar.provinceId && d.task.type === 'home' && d.soldiers > d.targetStrength * 0.9);
    if (donor) {
      const n = transferSoldiers(donor, gar, Math.min(gar.targetStrength * 0.5 - gar.soldiers, donor.soldiers * 0.2));
      if (n > 0) log(g, `${donor.name} sent ${n} men to reinforce ${the(gar.name)}.`);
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
      g.divisions.push({ id: g.nextDivisionId++, name, side: 'crown', command: 'state', kind: 'stateDivision', stateId: st.id, homeProvinceId: seat.id, provinceId: seat.id, location: 'settlement', soldiers: raised, wounded: 0, xp: 0, morale: 65, targetStrength: 1200, task: { type: 'home' } });
      log(g, `${st.governor} raised ${the(name)}.`, 'bad');
    }
  }
  g.kingdom.treasury = treasuries.get('crown')!.value;
  g.states.forEach((s) => (s.treasury = treasuries.get(s.id)!.value));
}

/** Healing, rest and the slow return of order. */
export function recover(g: GameState): void {
  for (const d of g.divisions) {
    const { recover: back, die } = weeklyWounds(g, d);
    d.wounded -= back + die;
    d.soldiers += back;
    g.dead += die;
    const m = moraleRecovery(d);
    d.morale = clamp(d.morale + m.gain, 0, m.cap);
  }
  for (const p of g.provinces) {
    p.rebelFatigue = Math.max(0, p.rebelFatigue - B.fatigueDecay);
    p.crownFatigue = Math.max(0, p.crownFatigue - B.fatigueDecay);
    if (p.controller === 'rebel') p.sympathy = clamp(p.sympathy + 0.6, 0, 100);
    else p.sympathy = clamp(p.sympathy - p.sympathy * 0.008, 0, 100);
  }
}

/** Scouts perk: warn of hunting columns closing in. */
function scoutReports(g: GameState): void {
  if (!hasPerk(g, 'scouts')) return;
  for (const b of rebelBands(g)) {
    const near = g.divisions.filter((d) => d.task.type === 'hunt' && d.soldiers > 0 && distance(d.provinceId, b.provinceId) <= 2);
    for (const d of near) {
      const dist = distance(d.provinceId, b.provinceId);
      log(g, `Scouts: ${d.name} (${d.soldiers} men) is ${dist === 0 ? 'here' : `${dist} province${dist > 1 ? 's' : ''} away`} from ${b.name}.`, 'bad');
    }
  }
}

export function crownTurn(g: GameState): void {
  updateIntel(g);
  assignTasks(g);
  moveAndFight(g);
  if (g.status !== 'playing') return;
  replenish(g);
  scoutReports(g);
}
