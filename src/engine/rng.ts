/** Seeded, serialisable RNG (mulberry32). State lives in a plain object so it survives save/load. */
export interface RngState {
  rngState: number;
}

export class Rng {
  constructor(private holder: RngState) {}

  /** Float in [0, 1). */
  next(): number {
    let t = (this.holder.rngState = (this.holder.rngState + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** Roughly normal noise around 1 with the given spread (sum of uniforms). */
  noise(spread: number): number {
    const u = (this.next() + this.next() + this.next()) / 3; // 0..1, peaked at 0.5
    return 1 + (u - 0.5) * 2 * spread;
  }

  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

export function seededRng(seed: number): Rng {
  return new Rng({ rngState: seed | 0 });
}
