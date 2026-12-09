import { Delaunay } from 'd3-delaunay';
import { seededRng } from '../rng';

export const MAP_W = 1000;
export const MAP_H = 1400;
export const GEOMETRY_SEED = 20261209;
const LAND_COUNT = 40;

export interface ProvinceGeometry {
  polygon: [number, number][];
  center: [number, number];
  neighbors: number[];
  coastal: boolean;
}

export interface WorldGeometry {
  provinces: ProvinceGeometry[];
}

function blobRadius(theta: number, phases: number[]): number {
  return 1 + 0.12 * Math.sin(3 * theta + phases[0]) + 0.08 * Math.sin(5 * theta + phases[1]) + 0.05 * Math.sin(9 * theta + phases[2]);
}

const CX = MAP_W / 2;
const CY = MAP_H / 2;
const RX = 420;
const RY = 610;

function inBlob(x: number, y: number, scale: number, phases: number[]): boolean {
  const dx = (x - CX) / RX;
  const dy = (y - CY) / RY;
  const r = Math.hypot(dx, dy);
  return r <= blobRadius(Math.atan2(dy, dx), phases) * scale;
}

function blobPoint(theta: number, scale: number, phases: number[]): [number, number] {
  const r = blobRadius(theta, phases) * scale;
  return [CX + Math.cos(theta) * r * RX, CY + Math.sin(theta) * r * RY];
}

function polygonCentroid(poly: [number, number][]): [number, number] {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length - 1; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[i + 1];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  a *= 0.5;
  if (Math.abs(a) < 1e-9) return poly[0];
  return [cx / (6 * a), cy / (6 * a)];
}

let cached: WorldGeometry | null = null;

/** The kingdom's geography. Fixed seed: every run plays on the same map. */
export function getGeometry(): WorldGeometry {
  if (cached) return cached;
  const rng = seededRng(GEOMETRY_SEED);
  const phases = [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)];

  // Best-candidate sampling for evenly spread province seeds.
  const land: [number, number][] = [];
  while (land.length < LAND_COUNT) {
    let best: [number, number] | null = null;
    let bestD = -1;
    for (let k = 0; k < 25; k++) {
      const p: [number, number] = [rng.range(0, MAP_W), rng.range(0, MAP_H)];
      if (!inBlob(p[0], p[1], 0.9, phases)) continue;
      let d = Infinity;
      for (const q of land) d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1]));
      if (d > bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) land.push(best);
  }

  const sea: [number, number][] = [];
  for (let i = 0; i < 64; i++) sea.push(blobPoint((i / 64) * Math.PI * 2, 1.13, phases));
  for (let i = 0; i < 40; i++) sea.push(blobPoint((i / 40) * Math.PI * 2 + 0.05, 1.45, phases));
  sea.push([0, 0], [MAP_W, 0], [0, MAP_H], [MAP_W, MAP_H]);

  const bounds: [number, number, number, number] = [0, 0, MAP_W, MAP_H];
  // Lloyd relaxation for rounder provinces.
  for (let iter = 0; iter < 3; iter++) {
    const v = Delaunay.from([...land, ...sea]).voronoi(bounds);
    for (let i = 0; i < land.length; i++) {
      const poly = v.cellPolygon(i) as [number, number][] | null;
      if (!poly) continue;
      const c = polygonCentroid(poly);
      if (inBlob(c[0], c[1], 0.95, phases)) land[i] = c;
    }
  }

  const delaunay = Delaunay.from([...land, ...sea]);
  const voronoi = delaunay.voronoi(bounds);
  const provinces: ProvinceGeometry[] = land.map((pt, i) => {
    const poly = (voronoi.cellPolygon(i) as [number, number][]).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as [number, number]);
    const all = [...delaunay.neighbors(i)];
    const neighbors = all.filter((n) => n < land.length).sort((a, b) => a - b);
    return {
      polygon: poly,
      center: [Math.round(pt[0]), Math.round(pt[1])],
      neighbors,
      coastal: all.some((n) => n >= land.length),
    };
  });
  cached = { provinces };
  return cached;
}
