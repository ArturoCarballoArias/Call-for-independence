/** All tuning numbers in one place. 1 turn = 1 week. */
export const B = {
  // Economy
  ruralTax: 0.035, // coin per rural inhabitant × prosperity per week
  urbanTax: 0.06, // coin per townsperson × prosperity per week
  stateShare: 0.7, // rest goes to the crown
  wage: 0.38, // coin per soldier per week (× tier wage multiplier)
  rebelWage: 0.3,
  rebelTaxShare: 0.45, // fraction of a held province's income rebels manage to collect
  woundedUpkeep: 0.5, // wounded cost this fraction of a wage

  // Recruitment
  crownRecruitCost: 3,
  rebelRecruitCost: 2.5,
  crownRecruitRate: 0.004, // of province population × loyalty per week, per province
  rebelRecruitRate: 0.009, // of province population × sympathy per recruit action
  fatiguePerRecruit: 0.35,
  fatigueDecay: 0.06,

  // Wounded
  woundedRecover: 0.22,
  woundedDie: 0.04,

  // Alert
  alertDecay: 1.5,
  alertRecruit: 2,
  alertRaid: 5,
  alertAttack: 7,
  alertBattleWon: 4,
  alertProvinceTaken: 10,
  alertAgitate: 1,

  // Crown response thresholds (alert)
  huntLocal: 12,
  huntRegional: 35,
  huntRoyal: 60,

  // Detection
  baseDetect: 0.12,
  detectPerAlert: 0.006,
  hiddenDetectFactor: 0.4,

  // Exposure (per band, 0..100)
  exposeThreshold: 60, // at or above this the band is exposed: the Crown knows where it is and may attack
  exposeRecruit: 10,
  exposeAgitate: 6,
  exposeRaidOutskirts: 30,
  exposeRaidSettlement: 40,
  exposeSneak: 15,
  exposeDecay: 10, // per week
  exposeDecayLow: 35, // per week while lying low
  exposeCarryOnMove: 0.3, // share kept when marching to another province
  exposeCarryOnRetreat: 0.5,

  // Crown attacks on exposed bands
  attackRatio: 1.1, // a commander attacks when he thinks he is this much stronger
  sallyRatio: 1.6, // a garrison leaves its walls only when clearly stronger

  // Ambush goals (per man in the ambushed column, at full effect)
  ambushRounds: 2,
  ambushKillShare: 0.6, // 'kill': share of the column's casualties who die
  plunderPerMan: 0.8, // 'plunder': coin seized from the pay chest
  burnPerMan: 1.5, // 'burn': coin of supplies destroyed
  burnMorale: 20,

  // Leader
  leaderCaptureOnRout: 0.3,
  leaderCaptureOnDestroyed: 0.5,
} as const;
