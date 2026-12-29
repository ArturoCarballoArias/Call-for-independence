# Agent guide: Call for Independence

How this repo works, where things are, and what state they're in. Read this before changing code.
Keep it current: if a change makes any of this wrong, update this file in the same commit.

## What the game is

A mobile-first, turn-based strategy game (1 turn = 1 week). The player leads a rebellion against the Crown of
**Valdren**, a fictional kingdom. The player starts in any province except the capital with a small band, grows
it, and tries to take the capital. Losing (leader captured) ends the run and earns **legacy** points that buy
permanent upgrades for the next run. The first run is meant to be very hard.

## Branches, deployment, versions

- `main` is the only branch and the default. Every push to `main` runs `.github/workflows/pages.yml`: `npm ci`,
  `npm test`, `npm run build`, then a deploy of `dist/` to GitHub Pages. The site lives under the repo path, which
  works because `vite.config.ts` uses `base: './'`.
- **Each commit is a version.** When you commit, bump the last number of `version` in `package.json` (1.0.x, e.g. 1.0.3 → 1.0.4)
  and add an entry at the top of `CHANGELOG.md` in the same commit.

## Stack and commands

- TypeScript (strict), React 19, Vite 8, Zustand 5, `d3-delaunay` (map geometry), `vite-plugin-pwa` (installable app), Vitest.
- No backend. Saves are in `localStorage`.

```bash
npm install
npm run dev        # dev server (--host, so a phone on the same network can open it)
npm test           # all tests (engine, perks, balance bot), about 1 s
npm run balance    # only the balance simulation; prints stats with --silent=false
npx tsc -p .       # type-check (npm run build also does this)
npm run build      # production build into dist/ (gitignored)
npm run preview    # serve dist/
```

Before committing, run `npx tsc -p .`, `npm test` and `npm run build`; all three must pass.

## Architecture: the one rule

`src/engine/` is **pure TypeScript with no React, DOM or storage**. All game rules live there. The UI only:

1. reads `GameState`,
2. calls engine functions through the store (`perform`, `endTurn`, `choosePerk`, `newGame`),
3. asks the engine whether an action is allowed (`blocked()`), never re-implementing rules.

The store clones the state (`structuredClone`) before every engine call, then saves and replaces it. Engine
functions **mutate** the `GameState` they are given.

All randomness goes through the seeded RNG (`rngOf(g)`), whose state is stored in `g.rngState`. Never use
`Math.random()` in the engine. The same state and the same actions give the same results, and tests rely on that.

## Directory map

```
src/
  main.tsx, App.tsx          React entry; App switches screens on store.screen
  engine/
    types.ts                 ALL game data types (GameState, Province, Division, Rebellion, BattleReport, Meta…)
    balance.ts               ALL tuning numbers (taxes, wages, recruit rates, alert thresholds, detection…)
    rng.ts                   mulberry32 RNG whose state is stored on an object
    util.ts                  helpers: path/distance on the map, divisionsIn()/divisionsAt(), isExposed()/addExposure(),
                             band()/activeBand()/rebelBands(), hasPerk(),
                             log(), addAlert(), takePop(), the()/The() for names starting with "The"
    world/geometry.ts        fixed-seed Voronoi map: 40 province polygons, centres, neighbours (cached)
    world/generate.ts        createWorld(): states, governors, settlements, populations, all starting divisions
    world/names.ts           name pools (kingdom, governors, provinces, settlements, units, rebel leaders)
    game.ts                  newGame(), endTurn() (the week loop), previewGame(), migrate() for old saves
    rebellion.ts             player actions: RebelAction union, blocked(), perform(); resolveAttack() answers a
                             pending Crown attack (fight, retreat behind a rearguard, or escape after a victory)
    plans.ts                 battlePlan() (who fights whom for an action, shared by perform and forecasts),
                             sneakChance(), pendingForces(), retreatOdds(), escapeChance()
    forecast.ts              estimates for the UI: forecastBattle() (simulates fight() on copies with its own RNG,
                             never changes the game), forecastAction() (with `overall`: surprise and spotted/betrayed
                             cases mixed by their odds, shown first in the dialog), forecastRecruit(), forecastStand()
    intel.ts                 intelLevel() (Scouts perk + Ears Everywhere upgrade, 0–3) and huntThreat(): hunters
                             searching or marching on a band, their find odds and trail odds, for the UI
    outlook.ts               weeklyWounds(), moraleRecovery() (used by recover()), restHeals() (used by the Rest action)
                             and divisionOutlook() for the UI; healing always returns at least one man
    ai.ts                    Crown turn: updateIntel → assignTasks → moveAndFight (queues attacks) → replenish →
                             scoutReports; also recover() (healing and morale, called by endTurn)
    war.ts                   battleOptions() (terrain, walls, bonuses); engage(): runs a battle in the world and applies every consequence
                             (casualties, prisoners, renown, alert, sympathy, leader capture, retreat, captures)
    battle.ts                fight(): the round-by-round battle simulation (works on Division objects only)
    economy.ts               income, upkeep, unpaid troops desert, prosperity recovery
    recruitment.ts           rebel and crown recruiting, transferSoldiers(), renownLevel()
    experience.ts            XP tiers, quality multipliers, XP dilution (blendXp/addSoldiers), powerOf()
    perks.ts                 in-run perks: PERKS list, checkLevelUp(), choosePerk()
    meta.ts                  permanent legacy UPGRADES, legacy points earned, buyUpgrade(), settleRun()
  store/game.ts              Zustand store: screens, tabs, selection, report queue, save/load, migration
  ui/
    format.ts                number formatting, labels (owner, task, alert)
    map/KingdomMap.tsx       SVG map with pan, pinch and wheel zoom; markers for armies and rebel bands
    map/ProvinceSheet.tsx    bottom sheet: province info and every contextual action button
    panels/                  TopBar, DivisionsList, DivisionRow, TurnLog, BattleReport (modal), Perks (modals),
                             Confirm (estimate before an action), IncomingAttack (fight or retreat),
                             DivisionDetail (tap any division)
    screens/                 MainMenu, NewRun (pick start province), Game, GameOver, Legacy, Settings
  styles/app.css             the only stylesheet; CSS variables at the top (dark, muted, one gold accent)
tests/
  engine.test.ts             world determinism and connectivity, crown solvency, XP, battle outcome spread,
                             soldier conservation in battle, population ledger
  perks.test.ts              level-ups, each perk with logic, band split/command/merge, per-band hunting, save migration
  places.test.ts             outskirts/settlement, sneaking, exposure, recruit range, forecasts, Crown attacks and
                             retreats (with the population ledger), XP in reports, save migration to v3
  balance.test.ts            runs each bot style for 30 runs with no upgrades and 30 fully upgraded; asserts no first-run
                             wins, a first-run median of 8–45 weeks, and maxed runs living much longer
  bot.ts                     headless players for the balance tests: "cautious" (flees and lies low) and "raider"
                             (ambushes and raids)
public/icon.svg              app icon
```

## Core model (see `types.ts`)

- **Kingdom → states → provinces.** 7 states (state 0 is the *Crownlands* around the capital), 40 provinces.
  A province has `ruralPop`/`ruralProsperity` (the outskirts), one `settlement` (village/town/city/capital,
  with `pop`, `prosperity`, `walls` 0–3), `sympathy` 0–100 (for the rebels; loyalty = 100 − sympathy),
  `controller` (`crown` | `rebel`), and recruiting fatigue for each side.
- **Map geometry is not in the save.** `getGeometry()` rebuilds it from a fixed seed. Province `id` = index in
  both `g.provinces` and `getGeometry().provinces`. Neighbours come from geometry (`neighborsOf`).
- **Division** = every military unit, crown or rebel. Exact `soldiers` and `wounded`, `xp` 0–1000, `morale` 0–100,
  `targetStrength` (what its commander refills it to), `homeProvinceId`, `provinceId`, `location`, and a `task`
  (`home` | `hunt` (with a `bandId`) | `retake` | `return`).
  `command` decides who pays: `king` → crown treasury, `state`/`garrison` → state treasury, `rebel` → rebel coin.
  Kinds: `royalGuard`, `royalElite`, `stateDivision`, `garrison`, `militia`, `rebelBand` (mobile), `rebelGarrison` (static).
- **Places.** Each province has two places: `location` is `'outskirts'` or `'settlement'`. Battles only involve units
  in the same place; walls only help defenders inside the settlement. Crown units at home sit inside their settlement;
  marching armies arrive in the outskirts and go back inside when home. Bands arrive in the outskirts; entering or
  leaving the settlement is an action (`enterSettlement`/`leaveSettlement`). A band can walk into a rebel-held
  settlement, or sneak into a Crown-held one if not exposed (`sneakChance`). Rebel garrisons live inside. A band must be
  outside to march, raid the countryside or lie in wait, and inside to leave a garrison. Use `divisionsAt()`.
- **Rebel bands.** `rebellion.bandId` is the leader's band, which is never deleted even at 0 men, because the leader
  lives on. `rebellion.activeBandId` is the band receiving orders. Extra bands exist only with the Hidden
  Network perk (`MAX_BANDS = 3`). Each band has its own `stance` (`none`/`hidden`/`ambush`) and `loud` flag,
  both reset at the end of the week.
- **Exposure** (`Division.exposure`, bands only, 0–100): actions add to it (amounts in `balance.ts`), battles set it to 100,
  it decays at the end of each week (faster when lying low and with sympathy), and marching away keeps 30%. At
  `B.exposeThreshold` the band is **exposed** (`isExposed`): the Crown always has a sighting, it may attack, and the
  band cannot ambush.
- **Ambushes** (`ambush` action, while not exposed) have a `goal`: `kill` | `plunder` | `burn`. A sprung ambush is a
  2-round hit-and-run (`BattleOptions.hitAndRun`: the column answers weakly, only up to 4× the band's men fight back,
  the band slips away, outcome `ambush_success`). Rewards come from `ambushReward()`/`applyAmbushReward()` in `plans.ts`
  (plunder moves coin from the column's payer treasury to the rebels; burn destroys treasury coin and sends the column
  home). If spotted (`ambushSpotChance`: band size, column size, wary hunters or a column ambushed in the last
  `B.waryWeeks` (`Division.wary`), Shadows, the band's experience) it is an open battle (`openBattle()`). How much of the
  column can be hit (`ambushReach`) and the reward grow with the band's experience and the Ambush Doctrine upgrade.
  `skillOf(d)` (0 green to 1 elite) and `xpCare(d)` in `plans.ts` are how experience enters these odds.
  `attack` with a `targetId` is the open "Battle" choice. Lie in wait still triggers a full-length ambush.
- **Holding out** (`Division.fortified` = weeks, undefined when not): defenders routed or driven back inside their own
  settlement by an enemy that was already inside (a rising, a strike or raid from within; never a siege or an assault
  from the outskirts) fall back into the stronghold (`strongholdOf()`: citadel/castle/armoury/old church, walls 1–3)
  instead of fleeing. Crown units do this only in their home province, rebels only as garrisons. A fortified unit can't be
  ambushed or attacked as a unit, doesn't fight raids, sally, attack or refill, and keeps the town from changing hands.
  `attack` then means storming it (`opt.walls`). Each week `holdOut()` (in `war.ts`) takes `B.holdoutLoss` of its men:
  `B.holdoutDefect` of them join the enemy inside, the rest die; at `B.holdoutSurrender` men or fewer it gives up (men go
  back to the town). It comes out when no enemy is left inside. A sprung ambush never pursues: a broken column only
  loses stragglers. An ambush on a unit inside a town uses the rising surprise. Burning a home unit's stores sets
  `Division.unsupplied` (weeks without refilling) instead of sending it away.
- **Raids** (`EngageOptions.raid`) are hit-and-run: no pursuit or prisoners, and beaten defenders stay put. A settlement
  raid from the outskirts has no surprise (walls if any, `homeGround`); from inside it uses the rising surprise. Inside a
  town (`homeGround`) a hit-and-run strike does not get the roadside-ambush limits (`reach`, weak reply). Raids use the
  wider `B.risingFortune` luck spread.
- **Crown intel** is kept for each band: `g.intel.sightings[bandId] = { provinceId, age }`. Exposed or loud bands are
  sighted; otherwise detection is a roll based on alert, sympathy, terrain, size, stance and exposure. A sighting
  expires after 4 weeks. The UI's "Noticed" label counts a sighting only if it is in the band's current province.
  **Escalation** keeps first runs hard: the Crown's alert has a floor that rises each week (`B.alertFloorPerWeek`, up to
  `B.alertFloorMax`, slowed by Quiet Work); a `bounty(g)` grows with the week and raises detection and search odds;
  hunters that miss a band may pick up its trail to the next province (`B.trackChance`) and ride after it at once
  (searching with `B.pursuitFind`); at regional/royal alert extra hunters cordon the provinces around a sighting.
- **Pending attacks** (`g.pendingAttacks`): the Crown never fights a band directly. When hunters find a band, an exposed
  band shares a place with a stronger Crown force (`B.attackRatio`), a garrison sallies against an exposed band in its
  outskirts (`B.sallyRatio`), or a retake reaches a settlement with a band inside, the attack is queued. `blocked()`
  returns "Answer the attack first." and `endTurn()` does nothing until each is answered with `resolveAttack()`.
  Each attack records its `reason` (`search` | `trail` | `exposed` | `sally` | `retake`, and `fromProvinceId` for a trail),
  which the attack dialog shows. A band with hunters searching its province is labelled **Hunted** whatever its
  exposure; `huntThreat()` says how much more the player is told (`intelLevel`).
  **Escape after a victory:** winning a battle sets `Division.freshWin` (`B.escapeWeeks`; a battle not won clears it). The next
  attack queued on that band uses it up and gets `escape: 'open'`: the UI first offers `resolveAttack(…, {type: 'escape'})`
  (`escapeChance()` in `plans.ts`). Success moves the whole band away and deletes its sighting; failure sets
  `escape: 'failed'` and leaves the attack pending for the usual fight or retreat.
  Retreat odds are in `retreatOdds()` (rearguard share, terrain, sympathy, experience, Escape Routes); a rearguard is
  at least `minRearguard()` (10%), and a band that slipped away leaves a fresh sighting next door. Lie in wait is still resolved automatically; a retake against a garrison
  without a band is still fought at once.
- **Population ledger:** people move between province population and soldiers. They leave the world only through
  `g.dead` (battle deaths, wounds, raids, executed prisoners). `tests/engine.test.ts` checks that
  population + soldiers + wounded + dead stays constant. Any new code that removes people must add them to `g.dead`.

## The week loop (`endTurn` in `game.ts`)

1. Player phase (before `endTurn`): first answer every pending attack (`resolveAttack`), then `perform()` one action per
   `actionsLeft`. Free actions: `detach`, `absorb`, `command`, `split`, and one `move` per week with the Forced March
   perk. Battles started by the player resolve right away. The UI shows an estimate (`forecast.ts`) before risky actions.
2. `crownTurn`: update intel → assign tasks (retake rebel provinces; hunt each sighted band once alert ≥ `huntLocal`,
   neighbouring states join at `huntRegional`, the King's elite at `huntRoyal`) → crown armies move one province
   (ambushes by bands lying in wait come first, then retakes, then searches for bands, then attacks on exposed bands
   and garrison sallies; attacks on bands are queued in `pendingAttacks`) → refill and reinforce → scout reports.
3. Economy (`runEconomy`), healing and morale (`recover`), units holding out (`holdOut`), prosperity recovery, `cleanup` (removes empty divisions).
4. Alert falls if no band was loud. Victory if the capital is rebel-held.
5. `turn++`, exposure decays (except for bands under attack), reset actions, stances and `loud`, then `checkLevelUp`.

## Battles (`battle.ts` → `war.ts`)

`fight()` runs up to 6 rounds (8 with walls). Each side's power = soldiers × quality (XP) × morale × modifiers
(terrain and walls help the defender; an ambush gives the attacker a first-round bonus and shocks the defender's morale;
a **rising** (`EngageOptions.rising`: a hidden band attacking from inside a Crown settlement) is a milder surprise
(`B.rising*`): the garrison fights on home ground from round 2, townsfolk help the side they favour (sympathy), luck
has a wider spread, and the plot can leak first (`risingLeakChance()`, the plan's `spotChance`), making it a fight
without surprise, with `BattleReport.risingBetrayed`. The UI shows simulated odds as "over 95%"/"under 5%", never 100%/0%;
a per-battle "fortune" roll of ±35% adds realistic upsets). Losses ≈ 5% of the enemy's power per round (square law),
capped at 35% of a side per round. Morale drains with losses and with being outmatched; a side breaks (rout, then a
heavy pursuit with captures) or withdraws in order (light pursuit); otherwise the result is a stalemate.
Outcomes are seen from the attacker's side: `decisive_victory`, `victory`, `pyrrhic_victory`, `stalemate`,
`repulsed`, `defeat`, `rout`. `MIRROR` flips them for the other side. `engage()` does the rest: prisoners
(20% of captured crown soldiers join a rebel win, the rest are released or ransomed; captured rebels die), XP
(every division with survivors or wounded learns, losers less; reports keep `xpBefore`/`xpAfter`),
renown, alert, sympathy, retreats, capture of provinces, and the leader's fate.

## Progression

- **In-run perks** (`perks.ts`): renown level = floor(sqrt(renown / 40)), so levels come at 40, 160, 360, 640…
  Each level offers 3 random perks not yet owned. `perkChoices` blocks every action (`blocked()` returns
  "Choose a perk first.") until `choosePerk()`. If every perk is owned, a level gives 60 coin instead. Each level also
  passively gives +3% combat (`rebelPowerBonus`) and +5% recruits.
  Perk effects are checked with `hasPerk(g, id)` where they apply:
  quartermaster→economy, scouts→ai/rebellion/ProvinceSheet, drillmasters/ransom/stubborn→war,
  firebrand/foragers/forcedMarch/hiddenNetwork→rebellion, surgeons→ai.recover.
- **Legacy upgrades** (`meta.ts`): permanent, bought with legacy points. They are copied into `g.upgrades` at run
  start and read as `g.upgrades.<id>` (levels). Meta is saved separately from the run.

## Saves

- `localStorage['cfi.save.v1']`: the current `GameState` (the key name is historical; the format version is
  `GameState.version`, currently `SAVE_VERSION = 6`). `localStorage['cfi.meta.v1']`: `Meta`.
- **If you change the shape of `GameState`, bump `SAVE_VERSION` and add a step to `migrate()` in `game.ts`, plus a
  test in `tests/perks.test.ts` (see "save migration").** Finished runs are not resumed.

## Balance

Tuning numbers are in `src/engine/balance.ts` (plus a few local constants in `battle.ts`, `meta.ts` and `perks.ts`).
After changing balance, run `npx vitest run tests/balance.test.ts --silent=false` and compare. Latest numbers
(the bot always picks the first perk offered):

| | wins / 30 | median weeks survived | avg legacy |
|---|---|---|---|
| First run, cautious bot | 0 | ~43 | ~34 |
| First run, raider bot | 0 | ~11 | ~20 |
| All upgrades maxed, cautious | 0 | ~166 | ~650 |
| All upgrades maxed, raider | 0 | ~46 | ~1180 |

With only 30 runs the maxed medians are noisy (200 seeds: cautious ~184, raider ~78). The bots are simple, so treat these as relative numbers, not as how a human will do. Legacy rewards deeds (battles won
×8, provinces taken ×30) more than weeks survived (×0.5), so hiding for a long time earns little. All upgrades cost about
3,200 legacy in total.

## Status

Done and tested:
- Fixed map, states, governors, settlements, finite population, economy
- Every division persistent and named, with exact counts; crown refills and reinforcement between divisions
- Battle simulation with partial outcomes and battle reports
- Crown AI: hunting with per-band intel, retaking provinces, raising levies, the king paying governors' debts
- Rebel actions: march, enter/sneak into/leave a settlement, recruit (random within a range, capped by the player),
  agitate, raid outskirts or settlement, assault or rise in a settlement, attack a unit, ambush (while hidden), lie low,
  lie in wait, rest, garrison, absorb
- Outskirts and settlements, per-band exposure, queued Crown attacks with fight or retreat behind a rearguard,
  garrison sallies; estimates for recruiting, battles, sneaking and retreats; division detail; XP in battle reports
- Experience tiers with dilution; in-run perks (10) and multiple bands; legacy upgrades (12); rebirth
- Mobile UI: menu, start picker, map with sheet, divisions list (filters and sort), log, battle report,
  perk choice, rebellion overview, game over, legacy, settings with a how-to-play section; PWA manifest and service worker

Known gaps and ideas, not built yet:
- The map doesn't pan to keep the selected province or band visible above the bottom sheet.
- Rebel garrisons can't move; there is no way to move men between provinces other than with bands.
- The bot (tests/bot.ts) never sneaks into settlements or uses the outskirts/settlement split on purpose.
- Crown AI is simple: no strategic defence of the capital beyond the static Royal Guard; field armies don't
  combine across states on their own; crown divisions never ambush.
- No population growth or natural deaths (by design for now); prosperity slowly recovers.
- No sound, no animations on the map, no tutorial beyond Settings → How to play.
- No Capacitor (native store) wrapper yet; it is a PWA deployed to GitHub Pages.
- The app icon is a single SVG; some platforms want PNG icons in the manifest.

## Conventions

- Keep the UI uncluttered: one dark theme, one accent colour, big touch targets. New information goes in sheets or
  modals, not more items in the top bar.
- Game text: use `the(name)` / `The(name)` when a sentence puts "the" before a unit name (many names already start
  with "The").
- Add new tuning numbers to `balance.ts`, and new data fields to `types.ts` (with a save migration).
- Tests: add a test in `tests/` for any rule change. The population ledger and battle conservation tests must
  stay green.
