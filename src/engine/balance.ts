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

  // Leader
  leaderCaptureOnRout: 0.3,
  leaderCaptureOnDestroyed: 0.5,
} as const;
