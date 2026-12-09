import type { Division, GameState } from '../engine/types';
import { B } from '../engine/balance';
import { huntThreat } from '../engine/intel';
import { strongholdOf } from '../engine/util';

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export const short = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n)}`);
export const pct = (v: number) => `${Math.round(v * 100)}%`;
/** An estimated chance from simulations: never promise certainty. */
export const odds = (v: number) => (v > 0.95 ? 'over 95%' : v < 0.05 ? 'under 5%' : pct(v));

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
  if (d.fortified !== undefined) return `Fortified in the ${strongholdOf(g.provinces[d.provinceId]).name}${d.fortified ? ` · week ${d.fortified}` : ''}`;
  if (d.unsupplied && d.task.type === 'home') return `Stores burned · cannot refill for ${d.unsupplied} week${d.unsupplied > 1 ? 's' : ''}`;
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

/**
 * How visible a rebel band is, in words the player can act on. Two things feed it: the exposure meter (attention the
 * band drew here) and a Crown sighting (an informer's report, which only matters if it points at where the band is now).
 */
export function exposureStatus(g: GameState, d: Division): { label: string; cls: 'unseen' | 'noticed' | 'spotted'; hint: string } {
  const e = d.exposure ?? 0;
  const seen = g.intel.sightings[d.id];
  const sightedHere = !!seen && seen.provinceId === d.provinceId;
  if (e >= B.exposeThreshold)
    return { label: 'Exposed', cls: 'spotted', hint: 'The Crown knows exactly where you are and may attack. You cannot ambush. March to another province and lie low.' };
  if (huntThreat(g, d).searching.length)
    return { label: 'Hunted', cls: 'spotted', hint: 'A Crown army is searching this province. Hidden or not, it may find you: march away, or lie low to make it harder.' };
  if (sightedHere) return { label: 'Noticed', cls: 'noticed', hint: 'An informer has reported you here, so hunters may come looking. Moving on throws them off.' };
  if (e >= B.exposeThreshold / 2) return { label: 'Noticed', cls: 'noticed', hint: 'People are talking. A few more loud actions here and you will be exposed.' };
  return { label: 'Hidden', cls: 'unseen', hint: 'Nobody knows you are here. You can ambush.' };
}

/** The two things behind the visibility label, spelled out. */
export function visibilityLines(g: GameState, d: Division): string[] {
  const e = Math.round(d.exposure ?? 0);
  const seen = g.intel.sightings[d.id];
  const left = seen ? 5 - seen.age : 0;
  const report = !seen
    ? 'Crown reports: none.'
    : seen.provinceId === d.provinceId
      ? `Crown report: seen here ${seen.age === 0 ? 'this week' : `${seen.age} week${seen.age > 1 ? 's' : ''} ago`}, forgotten in ${left} week${left > 1 ? 's' : ''} if not seen again.`
      : `The Crown thinks you are in ${g.provinces[seen.provinceId].name}. Its hunters will look there.`;
  return [`Exposure ${e} / 100 · exposed at ${B.exposeThreshold}.`, report, ...huntLines(g, d)];
}

const pc = (v: number) => (v > 0.95 ? 'over 95%' : v < 0.05 ? 'under 5%' : `${Math.round(v * 100)}%`);
const weeks = (n: number) => (n <= 1 ? 'next week' : `in ${n} weeks`);

/** What the rebels know of the hunters closing in; how much depends on the Scouts perk and Ears Everywhere. */
export function huntLines(g: GameState, d: Division): string[] {
  const t = huntThreat(g, d);
  const p = g.provinces[d.provinceId];
  const out: string[] = [];
  const names = (ds: Division[]) => (ds.length === 1 ? ds[0].name : `${ds[0].name} and ${ds.length - 1} more`);
  if (t.searching.length) out.push(`Hunters: ${names(t.searching)} ${t.searching.length > 1 ? 'are' : 'is'} searching ${p.name} this week.`);
  for (const c of t.coming.slice(0, 3)) out.push(`Hunters: ${c.d.name} is marching on ${p.name}, arriving ${weeks(c.eta)}; it searches the week after.`);
  if (t.find) out.push(`A search would find you: ${pc(t.find.stay)} as you are, ${pc(t.find.low)} lying low.`);
  if (t.trail) out.push(`If you march away and they miss you, they may follow your trail: ${pc(t.trail.min)}–${pc(t.trail.max)}, depending on where you go.`);
  if (t.level === 0) out.push('Armies on their way give no warning. The Scouts perk or the Ears Everywhere legacy upgrade bring warnings.');
  else if (!t.searching.length && !t.coming.length) out.push('Hunters: none heading here.');
  return out;
}

export const placeLabel = (g: GameState, d: Division) => (d.location === 'settlement' ? `in ${g.provinces[d.provinceId].settlement.name}` : `outskirts of ${g.provinces[d.provinceId].name}`);
