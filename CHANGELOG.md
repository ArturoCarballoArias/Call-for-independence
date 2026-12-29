# Changelog

Each commit on `main` is a version, numbered 1.0.x. Newest first.

## 1.0.6: A chance to escape after a victory

- **Escape the next army.** When a band has won a battle and another army comes for it that week or the next, a new
  dialog appears first: **Try to escape**, with the chance shown, or **Stay**. If it works, the whole band gets away to a
  neighbouring province with no losses and the Crown loses sight of it. If it fails, the usual attack dialog follows,
  where you can still fight or retreat behind a rearguard. Each victory gives one such chance. Rough ground, friendly
  locals, a small or seasoned band and Escape Routes improve it.

## 1.0.5: Settlements and outskirts, estimates, exposure, choosing how to answer an attack

- **Outskirts and settlement.** Each province now has two places. Bands march into the outskirts. Going into or out of
  the settlement costs an action. You can walk into your own towns; a hidden band can try to **sneak into** a Crown
  town (the estimate shows the chance the watch spots you). From inside you can raid the richer stores (×1.5 loot) or
  **rise up** against the garrison by surprise, with no walls to help it. Assaulting from outside means fighting
  whoever is inside, behind the walls. Crown units start inside their settlements; marching armies camp in the outskirts.
- **Estimates before acting.** Recruit, raids, assaults, open attacks, ambushes and sneaking in open a dialog first, and
  you can cancel. Recruiting now raises a random number within a range (60–120% of the expected); the dialog shows the
  range and cost, and a slider to take fewer. Battles show both sides' men and quality, the chance to win or lose and the
  likely losses (200 simulated battles, which never change the game).
- **Exposure.** Each band has an exposure meter, always shown: Hidden, Noticed, Exposed. Under it, two lines explain
  the label: the exposure number, and any Crown report (an informer's sighting): where it places you and when it
  fades. A report about a province you have left no longer makes you "Noticed". Recruiting, agitating and above
  all raiding and fighting fill it; it falls each week, faster while lying low ("Hide" is now **Lie low**) and in
  friendly provinces. Marching to another province keeps only 30% of it. An exposed band is known to the Crown and
  cannot ambush.
- **No automatic battles.** Sharing a place with Crown troops no longer means a fight. While hidden you can ambush any
  unit in the same place, or a marching army next door. The Crown attacks a band only once it is exposed or found by
  hunters. A strong garrison may **sally out** against an exposed band in its outskirts, leaving its town weakly held
  for a week.
- **Answering an attack.** After End week, each attack on a band shows a dialog: **Fight** (with an estimate) or
  **Retreat**, leaving a rearguard of as many men as you choose. The dialog shows the chance the retreat fails, which
  falls with a bigger rearguard, rough ground and friendly locals. If it fails, the whole band must fight. Rearguard
  survivors rejoin the band. A garrison in the settlement fights in the rearguard too.
- **Battle or ambush.** Against a Crown unit in the same place you choose:
  - **Battle:** a full fight to beat them and drive them off.
  - **Ambush** (only while hidden): a 2-round strike from cover, after which the band slips away. Pick a goal:
    **Kill** (more of their casualties die), **Plunder** (seize coin from their paymaster's treasury) or **Burn
    supplies** (their treasury loses coin, the column loses morale and turns back home).
  - Only the stretch of the column you fall on can fight back, so a sprung ambush works even against much larger
    armies. The risk is being spotted first (more likely for big bands, big columns and hunters who know you are
    near): then it is an open battle with no surprise. The dialog shows both cases, and the expected loot.
  - The battle report says whether the ambush was sprung, and what it took.
- **Risings are a gamble, not a sure thing.** Rising up from inside a town used the full surprise of a field ambush, so
  a band only slightly smaller than the garrison won every time for almost no losses. Now:
  - the surprise is milder, and from the second round the garrison fights on home ground;
  - townsfolk help whoever they favour (agitating first pays off);
  - street fighting is more of a gamble;
  - the plot can be betrayed first (likelier in loyal towns and with big bands, less with seasoned men): then the
    garrison is ready and you fight without surprise.
  - The dialog shows both cases and the overall chance to take the town. An even rising in a neutral town wins about
    6 times in 10; against twice your numbers, about 1 in 15.
- **Holding out.** Defenders routed in their own streets by an enemy already inside (after a rising, a strike or a raid
  from within) no longer flee the province. They fall back into the town's stronghold: the citadel of the capital, the
  castle of a city, the armoury of a town, the old church of a village. While **fortified**:
  - they can't be ambushed or attacked as a unit, and the town stays the Crown's until you **storm** the stronghold
    (the sheet shows "Storm the castle"; the stronghold has walls even in a village);
  - each week about 8% of them die of hunger and sickness or come over to you, so waiting them out works, if the
    Crown gives you time; a handful too small to hold gives up;
  - they come out once no enemy is left inside.
  An assault from outside still drives a beaten garrison out of the town, walls or not.
- **Ambushes:** a sprung ambush never runs down the enemy: a broken column only loses its stragglers, and no one is
  taken prisoner. Striking a unit inside a town uses the surprise of a rising, not of a roadside ambush. Burning the
  stores of a unit at home no longer sends it away: it stays, but can't refill its ranks for 3 weeks.
- **Raids on a settlement** used the full surprise of a roadside ambush, even from outside the walls, and a beaten
  garrison fled the town. Now:
  - from the outskirts the watch sees you coming: the defenders hold the walls and gates and fight on their own
    streets, with no surprise (59 raiders against 76 militia now succeed about 1 time in 7);
  - from inside (after sneaking in) it is a surprise strike like a rising, and a fair gamble (about 1 in 2);
  - either way the raiders grab what they can and go: beaten defenders stay in their town, and no one is chased down or
    taken prisoner. A raid from inside that routs the garrison still sends it into its stronghold.
- **Fix: a few wounded never healed.** Healing was a share of the wounded rounded to whole men, so 1 or 2 wounded
  rounded down to nobody, both with Rest and in the weekly recovery. Now at least one man returns each week and with
  each Rest, and the division screen shows exactly what Rest will do (for the band that gets your orders).
- **Hunted.** A hidden band can still be found by a Crown army that searches its province; before, nothing warned you.
  Now a band with hunters searching its province is marked **Hunted** (a dashed gold ring on the map), and the
  visibility panel lists the hunters. How much more you learn depends on your progress:
  - with nothing: only armies already searching your province;
  - level 1: also armies marching on it, and when they arrive;
  - level 2: also the chance a search finds you, as you are and lying low;
  - level 3: also the chance they follow your trail if you march away.
  The **Scouts** perk gives one level; the new legacy upgrade **Ears Everywhere** (2 levels, 25 and 50 legacy) gives
  the others.
- The attack dialog says how the Crown found you: a search, your trail, your exposure, a sally or a retake.
- **Honest ambush and rising estimates.** The dialog led with the odds if the ambush is sprung ("Likely victory"),
  and the chance of being spotted, which can mean losing half the band, sat lower down in grey. Now it opens with an
  **Overall** estimate that weighs both cases by their odds, followed by a line in red when being spotted (or betrayed)
  would likely be a defeat: "If spotted (30%): an open battle against 1,423 men. You would likely be beaten, and lose
  about 45 of your 83 men." The details of each case follow below.
- Estimates never show 100% or 0%: they show "over 95%" or "under 5%".
- **Division details.** Tap any division: men, wounded, how many wounded return or may die next week, what resting would
  heal, wages, morale, XP to the next tier and, for bands, visibility. Crown divisions show only what scouts can see.
- **Experience in battle reports.** Every division on both sides shows the XP it gained and any promotion. Losers learn
  too (a little more than before), including units left with only wounded.
- Map: a red ring marks an exposed band, a small square a band inside a settlement.
- The main menu shows the version number (read from `package.json` at build time) and the build (the short commit id),
  so you can tell whether your phone has picked up the latest build.
- Save format version 5. Older saves are converted automatically.
- **Harder first runs (the rebirth matters).** Without upgrades, a run is meant to end within a few dozen weeks:
  - The Crown escalates over time: its alert never falls below a floor that rises each week, and a growing bounty makes
    informers and searches more effective. Hunters that miss you may pick up your trail into the next province and
    ride after you at once; at higher alert, extra hunters block the provinces around your last sighting.
  - Ambushes are weaker out of the box: a sprung ambush hits a smaller part of the column, is spotted more often, and a
    column you ambushed stays wary for 3 weeks. Being spotted, or caught sneaking in, raises alert.
  - Retreats need a rearguard of at least 10% of the band, fail more often, and the Crown keeps a report of where you
    went.
  - Experience matters: seasoned bands are harder to spot in ambush, reach deeper into a column, carry off more, and
    retreat more safely. Green bands do worse than before.
  - Upgrades carry more weight: **Ambush Doctrine** also lets strikes reach deeper and raises plunder and burning;
    **Shadows** also makes ambushes harder to spot and talk of you fade faster; **Quiet Work** also slows the alert floor
    and makes exposure fade faster; **Escape Routes** also makes retreats fail less often.
  - Legacy rewards deeds more than survival: weeks survived ×0.5, battles won ×8, provinces taken ×30.
  - Balance bots (30 runs each, first run / all upgrades): cautious median 43 / 300 weeks (the test's cap), raider 11 / 58 weeks; no
    wins. Maxed raiders earn about 35× the legacy of a first run.

## 1.0.4: Fix for a white screen on some phones

- The build now targets older browsers too (iOS Safari 14+, Android Chrome 87+). Before, it required recent ones.
- Falls back to a plain copy of the game state where `structuredClone` is missing (Safari before 15.4).
- If the game fails to start, a screen now explains why (with the browser version) and offers to clear saved data,
  instead of a blank page. A crash during play shows a similar screen with options to reload or discard the game.

## 1.0.3: Version numbering

- Versions renumbered to 1.0.x, one per commit.

## 1.0.2: Branch `main`, GitHub Pages, changelog

- The development branch is now `main`.
- Every push to `main` runs the tests, builds the game and deploys it to GitHub Pages
  (`.github/workflows/pages.yml`).
- Added this changelog.

## 1.0.1: Level-up perks and multiple bands

- **Renown levels** are shown in the top bar. Each level offers a choice of 3 perks that last until the run ends.
  Actions wait until you pick one.
- **10 perks:** Quartermaster, Scouts, Drillmasters, Firebrand, Forced March, Field Surgeons, Ransom,
  Hidden Network, Foragers, Stubborn.
- **Hidden Network:** split off up to two extra bands, give each its own orders, and merge them back. If the leader's
  band is wiped out, the leader can escape to another band.
- The Crown now tracks, hunts and searches for **each band separately**. Hidden or ambushing posture is set per band.
- **Rebellion overview** (tap "Lv"): level, renown, perks, and switching between bands.
- Save format version 2. Saves from 1.0.0 are converted automatically.
- Fixed messages that read "the The …" for unit names starting with "The".
- Added `AGENTS.md`, a guide to the code for AI agents and contributors, and `CLAUDE.md`, which points to it.
- Tests for every perk with logic, splitting bands, per-band hunting, and save conversion.

## 1.0.0: First playable version

- Mobile-first, turn-based web app (React, TypeScript, Vite, Zustand) that can be installed from the browser.
- **The Kingdom of Valdren:** a fixed map of 40 provinces in 7 states, each state ruled by a named governor. Each
  province has its outskirts and one village, town or city; Valdrenhold is the capital.
- **Persistent named armies** with exact soldier counts, wounded, experience and morale: the Royal Guard, the
  King's elite, each governor's divisions, and a garrison in every settlement sized to its importance.
- **Finite population:** recruits come out of a province's population, and people die only in war or raids.
- **Economy:** taxes based on population and prosperity, wages per soldier, and unpaid troops who desert.
- **Battles fought in rounds**, decided by numbers, experience, morale, terrain, walls, ambush and luck. Results
  range from Decisive Victory to Rout, and a report shows each side's killed, wounded and captured.
- **Experience levels:** Green, Trained, Regular, Veteran and Elite. Taking in recruits or reinforcements lowers a
  division's experience.
- **Rebel actions:** march, recruit, agitate, raid, take a settlement, ambush, hide, lie in wait, rest, leave a
  garrison, absorb a garrison.
- **Crown AI:** the alert level rises with rebel actions. Governors hunt the rebels, then neighbouring states join,
  then the King's elite. Lost provinces are retaken, depleted divisions are refilled, and new levies are raised.
- **Rebirth:** a lost run earns legacy points for 11 permanent upgrades. The first run is meant to be very hard.
- Screens: main menu, choosing a start province, map with province panel, divisions list, log, battle reports,
  game over, legacy and settings.
- Tests for the engine and a balance simulation using a test bot.
