# Zombicide: Black Plague (web game)

A browser game of CMON's *Zombicide: Black Plague* (2015) that enforces the rules: the core box's tutorial and ten
quests, with the six Survivors, played by 1 to 6 players at one screen. The rules run in a command layer that refuses
any illegal command and names the page of the rule; the screen is a developer's test harness. Play online between
members of the owner's site comes later; the engine is shaped for it (`src/engine/server.ts`).

## Phase 1 (2026-12-06)

- **The board**: each quest's tiles, doors, Objectives, Spawn Zones, Vault doors, Exit and starting Zone from the
  owner's Tabletop Simulator save; Zones, Line of Sight, doors (coloured doors locked until their Objective), Vaults.
- **The Survivors**: Ann, Baldric, Clovis, Nelly, Samson and Silas with their Skill trees; experience and Danger
  Levels; every Action (Move, Search, Open a door, Reorganize/Trade, Melee, Ranged, Magic, Enchantment, Objectives,
  Noise, Do nothing); the inventory (Hands, Body, Backpack) and Wounds, Armor and the Shield.
- **Combat**: Dual weapons, the Targeting Priority Order, Friendly Fire, reloading, Dragon Bile and Dragon Fire, the
  Vault artifacts; all 25 Skills of the six Survivors.
- **The Zombies**: Walkers, Fatties, Runners, the Abomination and the Necromancer; the 54 Zombie cards (spawns, Double
  Spawn, Extra Activation, Necromancer), running out of miniatures, Noise, movement and splitting; the Players',
  Zombies' and End Phases.
- **The quests**: Q0 Danse Macabre (the tutorial) to Q10 Trial by Fire, with their special rules, won and lost.
- Hidden information (the decks' order, the colours of face-down Objectives, what an unopened Vault holds) is removed
  from every player's view.

The rules audit (`docs/rules-audit/`) lists every rule with its status, the sources used and the readings put to the
owner (ZBP-1 to ZBP-18).

## Phase 2

- Green Horde; Wulfsburg; Friends and Foes; No Rest for the Wicked; the Horde Box; Notorious Plagued Characters; the
  Massive Darkness crossover; In Tenebris.
- The extra Abominations, Necromancers and Zombie cards, the extra Vault deck, the Necromancer Cabals, 7+ Survivors and
  the expansions' Survivors and Skills.
- The save's other mission bags.
- The players' own choices where the game now makes them (ZBP-14, ZBP-18).
- Play online between members; a screen for players.

## Running it

```bash
npm install
npx vite --port 5241 --strictPort      # the harness: http://localhost:5241/?quest=q0&seed=1
npx vitest run                          # tests
npm run probes                          # random play of every quest
npm run build                           # static pages in dist/ (base "./")
npm run build:engine                    # dist-engine/zombicide-fantasy.js, the rules for a server
```

See `CLAUDE.md` for the layout of the code, the browser checks and the standing rules.
