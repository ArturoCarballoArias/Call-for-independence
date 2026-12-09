import { B } from './balance';
import { wageMultiplier } from './experience';
import type { Division, GameState, Province } from './types';
import { clamp, log, the } from './util';

export function provinceIncome(p: Province): { rural: number; urban: number } {
  return {
    rural: p.ruralPop * p.ruralProsperity * B.ruralTax,
    urban: p.settlement.pop * p.settlement.prosperity * B.urbanTax,
  };
}

export function upkeep(d: Division): number {
  const wage = d.side === 'rebel' ? B.rebelWage : B.wage;
  return (d.soldiers + d.wounded * B.woundedUpkeep) * wage * wageMultiplier(d.xp);
}

/** Who pays a division: 'crown', a state id, or 'rebel'. */
export function payer(d: Division): 'crown' | 'rebel' | number {
  if (d.side === 'rebel') return 'rebel';
  if (d.command === 'king') return 'crown';
  return d.stateId ?? 0;
}

export interface EconomySummary {
  crownIncome: number;
  stateIncome: number[];
  crownUpkeep: number;
  stateUpkeep: number[];
  rebelIncome: number;
  rebelUpkeep: number;
}

export function summarizeEconomy(g: GameState): EconomySummary {
  const s: EconomySummary = {
    crownIncome: 0,
    stateIncome: g.states.map(() => 0),
    crownUpkeep: 0,
    stateUpkeep: g.states.map(() => 0),
    rebelIncome: 0,
    rebelUpkeep: 0,
  };
  for (const p of g.provinces) {
    const { rural, urban } = provinceIncome(p);
    const total = rural + urban;
    if (p.controller === 'rebel') s.rebelIncome += total * B.rebelTaxShare;
    else {
      s.stateIncome[p.stateId] += total * B.stateShare;
      s.crownIncome += total * (1 - B.stateShare);
    }
  }
  for (const d of g.divisions) {
    const u = upkeep(d);
    const who = payer(d);
    if (who === 'rebel') s.rebelUpkeep += u * (g.rebellion.perks.includes('quartermaster') ? 0.85 : 1);
    else if (who === 'crown') s.crownUpkeep += u;
    else s.stateUpkeep[who] += u;
  }
  return s;
}

/** Unpaid soldiers lose heart and some walk home. */
function unpaid(g: GameState, divs: Division[], fraction: number): void {
  for (const d of divs) {
    d.morale = clamp(d.morale - 12 * fraction, 0, 100);
    if (d.morale < 35) {
      const leaving = Math.floor(d.soldiers * 0.04 * fraction);
      d.soldiers -= leaving;
      const home = g.provinces[d.homeProvinceId];
      home.ruralPop += leaving;
      if (leaving > 0 && d.side === 'rebel') log(g, `${leaving} unpaid men deserted ${the(d.name)}.`, 'bad');
    }
  }
}

export function runEconomy(g: GameState): EconomySummary {
  const s = summarizeEconomy(g);
  g.kingdom.treasury += s.crownIncome - s.crownUpkeep;
  g.states.forEach((st, i) => (st.treasury += s.stateIncome[i] - s.stateUpkeep[i]));
  g.rebellion.coin += s.rebelIncome - s.rebelUpkeep;
  if (s.rebelIncome > 0 || s.rebelUpkeep > 0)
    log(g, `Week's accounts: ${s.rebelIncome > 0 ? `+${Math.round(s.rebelIncome)} taxes, ` : ''}−${Math.round(s.rebelUpkeep)} wages.`);

  // The king bails out bankrupt governors when he can.
  for (const st of g.states) {
    if (st.treasury < 0 && g.kingdom.treasury > 2000) {
      const help = Math.min(-st.treasury + 500, g.kingdom.treasury * 0.3);
      st.treasury += help;
      g.kingdom.treasury -= help;
    }
  }

  if (g.kingdom.treasury < 0) {
    const owed = -g.kingdom.treasury;
    unpaid(g, g.divisions.filter((d) => payer(d) === 'crown'), clamp(owed / Math.max(1, s.crownUpkeep), 0, 1));
    g.kingdom.treasury = 0;
  }
  g.states.forEach((st) => {
    if (st.treasury < 0) {
      unpaid(g, g.divisions.filter((d) => payer(d) === st.id), clamp(-st.treasury / Math.max(1, s.stateUpkeep[st.id]), 0, 1));
      st.treasury = 0;
    }
  });
  if (g.rebellion.coin < 0) {
    const frac = clamp(-g.rebellion.coin / Math.max(1, s.rebelUpkeep), 0, 1);
    log(g, 'The rebellion could not pay its men this week.', 'bad');
    unpaid(g, g.divisions.filter((d) => d.side === 'rebel'), frac);
    g.rebellion.coin = 0;
  }
  return s;
}

/** Slow recovery of prosperity toward its natural level. */
export function recoverProsperity(g: GameState): void {
  for (const p of g.provinces) {
    p.ruralProsperity += (p.baseRuralProsperity - p.ruralProsperity) * 0.04;
    p.settlement.prosperity += (p.settlement.baseProsperity - p.settlement.prosperity) * 0.04;
  }
}
