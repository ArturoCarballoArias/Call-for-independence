import { seededRng, type Rng } from '../rng';
import { getGeometry } from './geometry';
import type { Division, Kingdom, Province, SettlementKind, StateInfo, Terrain } from '../types';
import * as N from './names';

export const WORLD_SEED = 7331;

export interface World {
  kingdom: Kingdom;
  states: StateInfo[];
  provinces: Province[];
  divisions: Division[];
  nextDivisionId: number;
}

const STATE_COLORS = ['#8a7a5a', '#5f7a8a', '#6d8a5f', '#8a6a5f', '#7a6d8a', '#5f8a7d', '#8a845f'];

function bfsDistances(start: number, neighbors: number[][]): number[] {
  const dist = neighbors.map(() => Infinity);
  dist[start] = 0;
  const q = [start];
  while (q.length) {
    const c = q.shift()!;
    for (const n of neighbors[c]) if (dist[n] === Infinity) {
      dist[n] = dist[c] + 1;
      q.push(n);
    }
  }
  return dist;
}

function settlementName(rng: Rng, used: Set<string>): string {
  for (;;) {
    const n = rng.pick(N.SETTLEMENT_ROOTS) + rng.pick(N.SETTLEMENT_SUFFIXES);
    if (!used.has(n)) {
      used.add(n);
      return n;
    }
  }
}

/** Build the kingdom at the dawn of a rebellion. Deterministic: same seed, same kingdom. */
export function createWorld(seed = WORLD_SEED): World {
  const geo = getGeometry();
  const rng = seededRng(seed);
  const n = geo.provinces.length;
  const neighbors = geo.provinces.map((p) => p.neighbors);
  const centers = geo.provinces.map((p) => p.center);

  // Capital: most central province.
  let capital = 0;
  let bestD = Infinity;
  centers.forEach(([x, y], i) => {
    const d = Math.hypot(x - 500, y - 700);
    if (d < bestD) {
      bestD = d;
      capital = i;
    }
  });

  // States: Crownlands around the capital, then six regions grown from far-apart seeds.
  const stateOf = new Array<number>(n).fill(-1);
  stateOf[capital] = 0;
  const crownNeighbors = [...neighbors[capital]]
    .sort((a, b) => Math.hypot(centers[a][0] - centers[capital][0], centers[a][1] - centers[capital][1]) - Math.hypot(centers[b][0] - centers[capital][0], centers[b][1] - centers[capital][1]))
    .slice(0, 3);
  for (const c of crownNeighbors) stateOf[c] = 0;

  const seeds: number[] = [];
  for (let s = 1; s < N.STATE_NAMES.length; s++) {
    let best = -1;
    let bestScore = -1;
    for (let i = 0; i < n; i++) {
      if (stateOf[i] !== -1 || seeds.includes(i)) continue;
      const anchors = [capital, ...seeds];
      const score = Math.min(...anchors.map((a) => Math.hypot(centers[i][0] - centers[a][0], centers[i][1] - centers[a][1])));
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    seeds.push(best);
    stateOf[best] = s;
  }
  let changed = true;
  while (changed) {
    changed = false;
    const sizes = new Array(N.STATE_NAMES.length).fill(0);
    stateOf.forEach((s) => s >= 0 && sizes[s]++);
    const order = seeds.map((_, i) => i + 1).sort((a, b) => sizes[a] - sizes[b]);
    for (const s of order) {
      const seed = seeds[s - 1];
      let pick = -1;
      let pickD = Infinity;
      for (let i = 0; i < n; i++) {
        if (stateOf[i] !== s) continue;
        for (const nb of neighbors[i]) {
          if (stateOf[nb] !== -1) continue;
          const d = Math.hypot(centers[nb][0] - centers[seed][0], centers[nb][1] - centers[seed][1]);
          if (d < pickD) {
            pickD = d;
            pick = nb;
          }
        }
      }
      if (pick >= 0) {
        stateOf[pick] = s;
        changed = true;
        break;
      }
    }
  }
  for (let i = 0; i < n; i++) if (stateOf[i] === -1) stateOf[i] = stateOf[neighbors[i][0]] >= 0 ? stateOf[neighbors[i][0]] : 0;

  // State seats: the seed province (capital for Crownlands).
  const seats = [capital, ...seeds];

  // Terrain, smoothed once.
  const terrains: Terrain[] = ['plains', 'plains', 'plains', 'forest', 'forest', 'hills', 'hills', 'marsh'];
  let terrain: Terrain[] = centers.map(() => rng.pick(terrains));
  terrain = terrain.map((t, i) => {
    const counts = new Map<Terrain, number>();
    for (const nb of neighbors[i]) counts.set(terrain[nb], (counts.get(terrain[nb]) ?? 0) + 1);
    const [top, c] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? [t, 0];
    return c >= 3 && rng.chance(0.6) ? top : t;
  });
  terrain[capital] = 'plains';

  // Settlement sizes.
  const kinds: SettlementKind[] = new Array(n).fill('village');
  for (let i = 0; i < n; i++) kinds[i] = rng.chance(0.45) ? 'town' : 'village';
  seats.forEach((s) => (kinds[s] = 'city'));
  kinds[capital] = 'capital';
  const extraCities = rng.shuffle([...Array(n).keys()].filter((i) => kinds[i] === 'town')).slice(0, 2);
  extraCities.forEach((i) => (kinds[i] = 'city'));

  const distCap = bfsDistances(capital, neighbors);
  const maxDist = Math.max(...distCap.filter(Number.isFinite));
  const usedNames = new Set<string>();
  const provNames = rng.shuffle([...N.PROVINCE_NAMES]);

  const provinces: Province[] = centers.map((_, i) => {
    const kind = kinds[i];
    const prosperity = kind === 'capital' ? 0.9 : kind === 'city' ? rng.range(0.6, 0.8) : kind === 'town' ? rng.range(0.45, 0.7) : rng.range(0.3, 0.6);
    const ruralProsperity = rng.range(0.35, 0.75) * (terrain[i] === 'marsh' ? 0.75 : terrain[i] === 'plains' ? 1.1 : 1);
    const pop =
      kind === 'capital' ? 120000 : kind === 'city' ? rng.int(18000, 50000) : kind === 'town' ? rng.int(4000, 14000) : rng.int(700, 2800);
    const ruralPop = kind === 'capital' ? 30000 : kind === 'city' ? rng.int(15000, 28000) : kind === 'town' ? rng.int(8000, 18000) : rng.int(4000, 11000);
    const walls = kind === 'capital' ? 3 : kind === 'city' ? 2 : kind === 'town' ? (rng.chance(0.5) ? 1 : 0) : 0;
    const remoteness = distCap[i] / maxDist;
    const sympathy = i === capital ? 2 : Math.round(Math.min(60, 6 + remoteness * 18 + (1 - ruralProsperity) * 18 + rng.range(0, 12)));
    return {
      id: i,
      name: provNames[i],
      stateId: stateOf[i],
      terrain: terrain[i],
      ruralPop,
      ruralProsperity: Math.min(0.85, ruralProsperity),
      baseRuralProsperity: Math.min(0.85, ruralProsperity),
      settlement: { name: kind === 'capital' ? N.CAPITAL_NAME : settlementName(rng, usedNames), kind, pop, prosperity, baseProsperity: prosperity, walls },
      sympathy,
      controller: 'crown',
      rebelFatigue: 0,
      crownFatigue: 0,
    };
  });

  const states: StateInfo[] = N.STATE_NAMES.map((name, s) => ({
    id: s,
    name,
    governor: N.GOVERNORS[s],
    seatProvinceId: seats[s],
    treasury: s === 0 ? 8000 : rng.int(6000, 10000),
    color: STATE_COLORS[s],
  }));

  const divisions: Division[] = [];
  let nextId = 1;
  // Every Crown unit starts at home, quartered inside its settlement.
  const add = (d: Omit<Division, 'id' | 'wounded' | 'morale' | 'targetStrength' | 'task' | 'provinceId' | 'location'> & { provinceId?: number }) => {
    divisions.push({ ...d, id: nextId++, wounded: 0, morale: 80, targetStrength: d.soldiers, task: { type: 'home' }, provinceId: d.provinceId ?? d.homeProvinceId, location: 'settlement' });
  };

  // Garrisons, scaled by the settlement's power.
  for (const p of provinces) {
    const s = p.settlement;
    const base = { side: 'crown' as const, command: 'garrison' as const, stateId: p.stateId, homeProvinceId: p.id };
    if (s.kind === 'village') add({ ...base, kind: 'militia', name: `${s.name} Militia`, soldiers: Math.round(30 + s.pop * rng.range(0.02, 0.045)), xp: rng.int(20, 130) });
    else if (s.kind === 'town') add({ ...base, kind: 'garrison', name: `${s.name} Watch`, soldiers: Math.round(s.pop * rng.range(0.045, 0.065)), xp: rng.int(110, 280) });
    else if (s.kind === 'city') add({ ...base, kind: 'garrison', name: `${s.name} City Guard`, soldiers: Math.round(s.pop * rng.range(0.04, 0.055)), xp: rng.int(200, 380) });
    else add({ ...base, kind: 'garrison', name: `${s.name} City Watch`, soldiers: 2600, xp: 380 });
  }

  // The Crown.
  add({ side: 'crown', command: 'king', kind: 'royalGuard', name: 'The Royal Guard', stateId: 0, homeProvinceId: capital, soldiers: 3000, xp: 820 });
  const eliteHomes = [capital, ...crownNeighbors];
  N.ROYAL_ELITE_NAMES.forEach((name, i) =>
    add({ side: 'crown', command: 'king', kind: 'royalElite', name, stateId: 0, homeProvinceId: eliteHomes[(i + 1) % eliteHomes.length], soldiers: [2200, 1900, 1600][i], xp: rng.int(600, 720) }),
  );

  // Governors' divisions.
  for (const st of states) {
    if (st.id === 0) continue;
    const own = provinces.filter((p) => p.stateId === st.id);
    const towns = own.filter((p) => p.id !== st.seatProvinceId && p.settlement.kind !== 'village');
    const second = towns.length ? rng.pick(towns).id : rng.pick(own).id;
    const styles = rng.shuffle([...N.STATE_DIVISION_STYLES]);
    const surname = st.governor.split(' ').slice(-1)[0];
    const count = own.length >= 6 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const name = k === count - 1 ? `${surname}'s Own` : `${N.ORDINALS[k]} ${st.name} ${styles[k]}`;
      add({ side: 'crown', command: 'state', kind: 'stateDivision', name, stateId: st.id, homeProvinceId: k === 1 ? second : st.seatProvinceId, soldiers: rng.int(900, 2100), xp: k === count - 1 ? rng.int(380, 520) : rng.int(160, 400) });
    }
  }

  const kingdom: Kingdom = { name: N.KINGDOM_NAME, king: N.KING_NAME, capitalProvinceId: capital, treasury: 25000, alert: 0 };
  return { kingdom, states, provinces, divisions, nextDivisionId: nextId };
}
