import type { Division, GameState } from '../engine/types';
import { B } from '../engine/balance';

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export const short = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n)}`);
export const pct = (v: number) => `${Math.round(v * 100)}%`;

export function ownerLabel(g: GameState, d: Division): string {
  if (d.side === 'rebel') return d.id === g.rebellion.bandId ? `Led by ${g.rebellion.leader}` : d.kind === 'rebelBand' ? 'Rebel band' : 'Rebel garrison';
  if (d.command === 'king') return d.kind === 'royalGuard' ? 'Royal Guard' : "King's army";
  const st = d.stateId !== null ? g.states[d.stateId] : null;
  if (d.command === 'garrison') return `Garrison · ${st?.name ?? ''}`;
  return st ? `${st.name} · ${st.governor.split(' ').slice(-1)[0]}` : 'State army';
}

export function sideColor(g: GameState, d: Division): string {
  if (d.side === 'rebel') return 'var(--rebel)';
  if (d.command === 'king') return 'var(--accent)';
  return d.stateId !== null ? g.states[d.stateId].color : 'var(--muted)';
}

export function taskLabel(g: GameState, d: Division): string | null {
  switch (d.task.type) {
    case 'hunt':
      return `Hunting rebels → ${g.provinces[d.task.targetProvinceId].name}`;
    case 'retake':
      return `Marching to retake ${g.provinces[d.task.targetProvinceId].name}`;
    case 'return':
      return 'Returning home';
    default:
      return null;
  }
}

export function alertLabel(a: number): string {
  if (a < 12) return 'Calm';
  if (a < 35) return 'Watchful';
  if (a < 60) return 'Alarmed';
  if (a < 85) return 'Hunting';
  return 'Total war';
}

/** How visible a rebel band is, in words the player can act on. */
export function exposureStatus(g: GameState, d: Division): { label: string; cls: 'unseen' | 'noticed' | 'spotted'; hint: string } {
  const e = d.exposure ?? 0;
  const sighted = !!g.intel.sightings[d.id];
  if (e >= B.exposeThreshold)
    return { label: 'Exposed', cls: 'spotted', hint: 'The Crown knows exactly where you are and may attack. You cannot ambush. March to another province and lie low.' };
  if (sighted || e >= B.exposeThreshold / 2)
    return { label: 'Noticed', cls: 'noticed', hint: sighted ? 'Informers have reported you here. Hunters may come looking.' : 'People are talking. A few more loud actions here and you will be exposed.' };
  return { label: 'Hidden', cls: 'unseen', hint: 'Nobody knows you are here. You can ambush.' };
}

export const placeLabel = (g: GameState, d: Division) => (d.location === 'settlement' ? `in ${g.provinces[d.provinceId].settlement.name}` : `outskirts of ${g.provinces[d.provinceId].name}`);
