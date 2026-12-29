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
  restHeal: 0.3, // share of a band's wounded that a week of Rest returns at once (at least one man)

  // Alert
  alertDecay: 1.5,
  // The Crown never forgets a rebellion: alert cannot fall below turn × alertFloorPerWeek (up to alertFloorMax).
  alertFloorPerWeek: 1.0, // (×0.92 per Quiet Work level)
  alertFloorMax: 70,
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
  exposeDecay: 8, // per week (Quiet Work and Shadows speed it up)
  exposeDecayLow: 25, // per week while lying low
  exposeCarryOnMove: 0.3, // share kept when marching to another province
  exposeCarryOnRetreat: 0.5,

  // Bounty: the longer the leader is at large, the more informers talk. Detection × (1 + min(max, weeks × perWeek)).
  bountyPerWeek: 0.025,
  bountyMax: 1.5,
  trackChance: 0.5,
  // Risings: a band inside a Crown settlement strikes the garrison by surprise.
  risingPower: 2.2, // first-round surprise (an ambush in the field has 2.4)
  risingShock: 1.5, // first volley (field ambush 1.8)
  risingPanic: 14, // garrison morale lost to the shock (field ambush 22+)
  risingReply: 0.9, // garrison's answer in round 1 (field ambush 0.5)
  risingHome: 1.2, // the garrison knows the streets: from round 2, or from the start if the plot leaked
  risingTown: 0.12, // townsfolk help whoever they favour: ±12% at sympathy 0 or 100
  risingFortune: 1.0, // street fighting is chaotic: a wider spread of luck than a field battle (0.35)
  // Holding out: a unit routed in its own streets falls back into the stronghold.
  holdoutLoss: 0.08, // share of a fortified unit lost each week to hunger, sickness and desertion
  holdoutDefect: 0.5, // of those, the share who go over to the enemy inside the town (the rest die)
  holdoutMorale: 6, // morale lost each week holed up
  holdoutSurrender: 6, // a fortified unit this small gives up
  burnUnsupplied: 3, // weeks a unit whose stores burned at home cannot refill
  risingLeak: 0.14, // chance the plot is betrayed, before town loyalty, band size and experience
  pursuitFind: 0.7, // searching right after a forced march on a fresh trail
  cordonRegional: 2, // extra hunting columns sent to provinces around a sighting at regional alert
  cordonRoyal: 4, // hunters who miss a band may follow its trail into the next province

  // Crown attacks on exposed bands
  attackRatio: 1.1, // a commander attacks when he thinks he is this much stronger
  sallyRatio: 1.6, // a garrison leaves its walls only when clearly stronger

  // Ambush goals (per man in the ambushed column, at full effect)
  ambushRounds: 2,
  ambushKillShare: 0.6, // 'kill': share of the column's casualties who die
  plunderPerMan: 0.3, // 'plunder': coin seized from the pay chest (×1.25 per Ambush Doctrine level)
  burnPerMan: 0.6, // 'burn': coin of supplies destroyed (same scaling)
  burnMorale: 20,
  // How much of a column can fight back in a strike, as a multiple of the band's men:
  // base + per Ambush Doctrine level + up to `ambushReachXp` for an Elite band.
  ambushReach: 2,
  ambushReachDoctrine: 0.5,
  ambushReachXp: 1.5,
  ambushSpot: 0.25, // base chance a column spots an ambush
  ambushSpotWary: 0.5, // hunters who know the band is near, or a column ambushed recently
  waryWeeks: 3, // a column that was ambushed stays on guard this long
  alertSpotted: 4, // extra alert when an ambush or sneaking-in is spotted

  // Retreats
  minRearguard: 0.1, // share of the band that must stay behind to cover a retreat
  retreatBase: 0.8, // failure chance with no cover, before terrain, size, sympathy, experience and upgrades
  retreatCover: 0.55, // how much a strong rearguard takes off it

  // Escaping the next army after a won battle (no rearguard, no losses; if it fails the usual choice follows)
  escapeWeeks: 2, // a victory gives the chance against an attack in this many end-of-weeks (used once)
  escapeFail: 0.6, // failure chance before terrain, size, sympathy, experience and Escape Routes

  // Leader
  leaderCaptureOnRout: 0.3,
  leaderCaptureOnDestroyed: 0.5,
} as const;
