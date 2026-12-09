# Changelog

Each commit on `main` is a version, numbered 1.0.x. Newest first.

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
