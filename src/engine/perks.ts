import { renownLevel } from './recruitment';
import type { GameState } from './types';
import { log, rngOf } from './util';

/** In-run perks: picked on each renown level-up, lost when the run ends. Legacy upgrades (meta.ts) are the permanent ones. */
export interface PerkDef {
  id: string;
  name: string;
  desc: string;
}

export const PERKS: PerkDef[] = [
  { id: 'quartermaster', name: 'Quartermaster', desc: 'Rebel wages cost 15% less.' },
  { id: 'scouts', name: 'Scouts', desc: 'Know when the Crown has spotted your bands, better warnings of hunters (+1 intel, stacks with Ears Everywhere), and spring ambushes on wary columns more often.' },
  { id: 'drillmasters', name: 'Drillmasters', desc: 'Rebel divisions gain 25% more experience from battle.' },
  { id: 'firebrand', name: 'Firebrand', desc: 'Agitating also raises sympathy in neighbouring provinces, at half strength.' },
  { id: 'forcedMarch', name: 'Forced March', desc: 'Once per week, a march costs no action.' },
  { id: 'surgeons', name: 'Field Surgeons', desc: 'Rebel wounded heal faster and fewer die of their wounds.' },
  { id: 'ransom', name: 'Ransom', desc: 'Captured Crown soldiers are ransomed for 4 coin each before release.' },
  { id: 'hiddenNetwork', name: 'Hidden Network', desc: 'Split off up to two extra bands that march and fight on their own orders.' },
  { id: 'foragers', name: 'Foragers', desc: 'Raids carry off 40% more and anger the locals less.' },
  { id: 'stubborn', name: 'Stubborn', desc: 'Rebels fight 10% harder when defending.' },
];

export const perkDef = (id: string) => PERKS.find((p) => p.id === id);

export const LEVEL_SPOILS = 60;

/** Renown needed to reach a level (inverse of renownLevel). */
export function renownForLevel(level: number): number {
  return level * level * 40;
}

/** Offer a perk choice if renown has passed the next level. One level at a time. */
export function checkLevelUp(g: GameState): void {
  const r = g.rebellion;
  if (r.perkChoices || g.status !== 'playing') return;
  if (renownLevel(r.renown) <= r.level) return;
  r.level++;
  const open = PERKS.filter((p) => !r.perks.includes(p.id)).map((p) => p.id);
  if (!open.length) {
    r.coin += LEVEL_SPOILS;
    log(g, `Level ${r.level}: word of your deeds brings ${LEVEL_SPOILS} coin from sympathisers.`, 'good');
    checkLevelUp(g);
    return;
  }
  r.perkChoices = rngOf(g).shuffle(open).slice(0, 3);
  log(g, `The rebellion grows in renown: level ${r.level}.`, 'good');
}

export function choosePerk(g: GameState, id: string): boolean {
  const r = g.rebellion;
  if (!r.perkChoices?.includes(id)) return false;
  r.perks.push(id);
  r.perkChoices = null;
  log(g, `New perk: ${perkDef(id)!.name}.`, 'good');
  checkLevelUp(g);
  return true;
}
