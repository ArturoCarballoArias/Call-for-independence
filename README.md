# Call for Independence

A mobile-first, turn-based strategy game. You lead a rebellion against the Crown of **Valdren**, a fictional
kingdom of 7 states, 40 provinces and one capital. Each turn is one week.

## Play

```bash
npm install
npm run dev      # open the printed URL on your phone (same Wi-Fi) or in a desktop browser
npm test         # engine tests + balance simulation
npm run build    # production build (installable PWA) into dist/
```

The game is an installable web app (PWA): open it on a phone and use "Add to Home Screen". It can be wrapped with
Capacitor later for the App Store and Play Store; no game code would need to change.

## How it works

- **Kingdom:** King → states (each with a governor) → provinces. Each province has its outskirts (rural population)
  and one settlement (village, town, city, or the capital). The map is generated from a fixed seed, so it is the same
  on every run.
- **Persistent armies:** every division is named and has an exact number of soldiers, wounded, experience and morale:
  the Royal Guard and the King's elite, each governor's divisions, and a garrison in every settlement sized to its
  importance.
- **Finite population:** soldiers are recruited from the province's population. People are only lost through war
  (and raids). A test checks that the population ledger always balances.
- **Economy:** taxes from outskirts and settlements (population × prosperity) pay soldiers' wages. Unpaid troops lose
  morale and desert. Raids and battles lower prosperity.
- **Battles:** fought in rounds. Losses follow a Lanchester-style square law, scaled by experience, morale, terrain,
  walls, ambush surprise and the luck of the day. Sides break and rout, or withdraw in order, or night falls on a
  stalemate. Results run from Decisive Victory to Rout, with killed / wounded / captured counts for each side.
- **Experience:** Green → Trained → Regular → Veteran → Elite. Changes after every battle; recruits and transfers from
  other divisions dilute it.
- **The Crown reacts:** rebel actions raise the alert level. Governors send divisions to hunt you, neighbouring
  governors join in, then the King sends his elite. Lost provinces are retaken.
- **Renown and perks:** battles, raids and conquests earn renown. Each new level offers a choice of 3 perks for
  the current run, such as Forced March, Scouts, Field Surgeons, or Hidden Network (split off extra bands that
  take their own orders).
- **Rebirth:** when your leader is captured, the run's achievements become legacy points for permanent upgrades.
  The first run is meant to be very hard.

## Code layout

See [AGENTS.md](AGENTS.md) for the full guide to the code structure, game rules, and current status.


- `src/engine/`: pure TypeScript simulation, with no UI code (world generation, battle, economy, AI, actions, meta).
  Tuning numbers live in `src/engine/balance.ts`.
- `src/store/game.ts`: Zustand store, save and load (localStorage).
- `src/ui/`: React screens, the SVG map with pan and pinch-zoom, sheets and panels.
- `tests/`: engine tests and a headless bot (`tests/bot.ts`) used for the balance checks.
