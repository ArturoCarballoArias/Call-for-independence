import type { GameState, Meta } from './types';

export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  max: number;
  cost: number; // cost of level 1; level n costs cost × n
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'veterans', name: 'Loyal Core', desc: '+15 men in your starting band', max: 5, cost: 20 },
  { id: 'startXp', name: 'Old Soldiers', desc: 'Starting band is more experienced', max: 4, cost: 25 },
  { id: 'coffers', name: 'Hidden Coffers', desc: '+60 starting coin', max: 5, cost: 15 },
  { id: 'recruiter', name: 'Silver Tongue', desc: 'More recruits, 10% cheaper', max: 4, cost: 30 },
  { id: 'agitator', name: 'Pamphleteers', desc: '+25% sympathy from agitating', max: 4, cost: 20 },
  { id: 'ambush', name: 'Ambush Doctrine', desc: '+15% ambush strength, strikes reach deeper into a column, +25% plunder and burning', max: 4, cost: 30 },
  { id: 'tactician', name: 'Field Tactics', desc: '+5% combat strength', max: 5, cost: 40 },
  { id: 'shadows', name: 'Shadows', desc: 'Harder to find or spot in ambush; talk of you dies down faster', max: 4, cost: 30 },
  { id: 'quiet', name: 'Quiet Work', desc: 'Crown alert rises 8% slower; your exposure fades 15% faster', max: 4, cost: 30 },
  { id: 'informers', name: 'Ears Everywhere', desc: 'Villagers warn you of hunters: armies on their way, then their odds of finding you. Stacks with the Scouts perk', max: 2, cost: 25 },
  { id: 'escape', name: 'Escape Routes', desc: 'Leader is less likely to be captured; retreats fail 15% less often', max: 3, cost: 35 },
  { id: 'secondAction', name: 'Two Hands', desc: '+1 action every week', max: 1, cost: 250 },
];

export function upgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.cost * (currentLevel + 1);
}

export function newMeta(): Meta {
  return { legacy: 0, totalLegacyEarned: 0, runs: 0, victories: 0, upgrades: {}, bestTurns: 0 };
}

export function legacyEarned(g: GameState): number {
  const s = g.rebellion.stats;
  const pts =
    // Deeds count more than hiding: a cautious run that never fights earns little.
    s.turnsSurvived * 0.5 +
    s.battlesWon * 8 +
    s.enemiesKilled / 25 +
    s.provincesTaken * 30 +
    s.maxProvinces * 8 +
    g.rebellion.renown / 15 +
    (g.status === 'victory' ? 300 : 0);
  return Math.max(10, Math.round(pts));
}

export function buyUpgrade(meta: Meta, id: string): boolean {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return false;
  const lvl = meta.upgrades[id] ?? 0;
  if (lvl >= def.max) return false;
  const cost = upgradeCost(def, lvl);
  if (meta.legacy < cost) return false;
  meta.legacy -= cost;
  meta.upgrades[id] = lvl + 1;
  return true;
}

/** Bank a finished run into the meta-progression. Returns legacy gained. */
export function settleRun(meta: Meta, g: GameState): number {
  const pts = legacyEarned(g);
  meta.legacy += pts;
  meta.totalLegacyEarned += pts;
  meta.runs += 1;
  if (g.status === 'victory') meta.victories += 1;
  meta.bestTurns = Math.max(meta.bestTurns, g.rebellion.stats.turnsSurvived);
  return pts;
}
