# Zombicide: Black Plague (web game)

A browser game of CMON's *Zombicide: Black Plague* (2015, the core box; 1 to 6 Survivors shared among 1 to 6 players)
that enforces the rules, built on the stack and the playbook of The U.S. Civil War (`../the-us-civil-war`,
`docs/playbook/`), as Salerno '43 and Tyrants of the Underdark were. Phase 1 (2026-12-06): the board (Zones, Line of
Sight, doors, Vaults), the six Survivors with their Skill trees, experience and Danger Levels, every Action, the
inventory and Wounds; combat with Dual weapons, the Targeting Priority Order, Friendly Fire, Dragon Bile and Dragon
Fire and the Vault artifacts; all Zombie types, the Necromancer, the Zombie cards, extra Activations, running out of
miniatures, Noise, movement and splitting; the Players', Zombies' and End Phases; the tutorial and the ten quests with
the layouts of the owner's save, through a command layer, and a one-screen test harness. The expansions and play
online between members are later phases; the engine is shaped for them (`src/engine/server.ts`). React + Vite +
TypeScript; tests with vitest.

## Working agreement

The owner's standing rules for work on this game and the site live in the site repository:
HartXXX/inmygoop, `docs/working-agreement.md`. Read it before starting. Where it and this file disagree, it wins.
On the site this game is served from `public/members/zombicide-black-plague/`.

The rules were read from the "Rules and Quests" book (First Edition, January 2016) linked from the owner's Tabletop
Simulator save; the layouts, cards and Survivors from the save itself (see `docs/rules-audit/README.md`). Neither the
save nor the book is kept in the repository: the save goes in the git-ignored `vendor/tts/cache/`, downloads in the
git-ignored `rules/`. Do not copy rule text into the repository beyond short quotations in comments, tests and docs.

## Where things are

| Path | What |
| --- | --- |
| `src/rules/data.ts` | Survivors, cards, Zombie cards, Zombie stats and miniatures, quests (from `src/data/`) |
| `src/rules/map.ts` | Each quest's board: Zones, doors, Vaults, buildings; movement, distances, Line of Sight |
| `src/rules/state.ts` | The game's state (`Shared`): Survivors, Zombies, decks, doors, Noise, Spawn Zones, pending decisions |
| `src/rules/random.ts` | The seeded random source and shuffles (randomness is an input) |
| `src/engine/session.ts` | The command layer: every change to a game is `runCommand(shared, local, command, { random })`; `newGame` |
| `src/engine/actions.ts` | The Survivors' Actions; every refusal names its page |
| `src/engine/zombies.ts` | The Zombies' Phase (attacks, Wounds, Armor, moves, splits, spawns, Necromancers) and the End Phase |
| `src/engine/quest.ts` | Locked doors, Objectives' effects, winning and losing |
| `src/engine/core.ts` | Shared helpers: refusals, the log, cards, inventory, experience, Skills |
| `src/engine/choices.ts` | Every legal command for a seat now, with a label (the harness's buttons, the probe's moves) |
| `src/engine/server.ts` | `create`, `waitingFor`, `mayAct`, `act`, each seat's view (`viewFor`), `summary` |
| `src/engine/testing.ts` | Test helpers: `blank`, `put`, `equip`, `only`, `send`, `refusal`, `dice`, `at` |
| `src/App.tsx` | The one-screen test harness (a developer's page, not offered to players); `window.__zbp` for browser checks |
| `src/data/`, `public/tiles/` | Cards, Survivors, tiles, quests and the tile pictures (generated; see `vendor/`) |
| `vendor/` | `extract_tts.py` (the generator) and its hand tables (`equipment.json`, `spawn_cards.json`, `survivors.json`, `tiles.json`, `quests.json`) |
| `docs/rules-audit/` | One row per rule, Skill, card and quest with its status; `README.md` has the counts, the sources, the readings for the owner (ZBP-n) and what is open |
| `tools/` | Map notes (`tools/mapwork/FIELD-NOTES.md`), browser checks (`tools/browser/`), the random-play probe (`tools/probes/`), audit counts (`tools/audit/`) |

## Commands a game takes

All listed at the top of `src/engine/session.ts`. Actions: `move`, `bloodlust`, `search`, `arrange`, `trade`, `open`,
`attack`, `reload`, `bile`, `ignite`, `enchant`, `take`, `artifact`, `noise`, `end` (with `escape` through the Exit).
Free: `discard`, `eat`. Decisions (`shared.pending`, asked of `pending.seat`): `wounds`, `shield`, `reroll`, `skill`,
`removeSpawn`. Screen only: `select`.

## Commands

```bash
npm install
npx vite --port 5241 --strictPort                    # the harness at one screen (?quest=q2&seed=11&survivors=ann,clovis)
npx vitest run                                        # all tests
npx tsc --noEmit -p .                                 # types
npm run build                                         # the static pages (base "./")
npm run build:engine                                  # dist-engine/zombicide-fantasy.js: the rules without React, for a server
npm run probes                                        # the random-play probe (GAMES=n per quest, ROUNDS=n)
BASE=http://localhost:5241/ SHOTS=<dir> node tools/browser/tutorial.mjs   # Q0 won by clicks, the harness running
BASE=http://localhost:5241/ SHOTS=<dir> node tools/browser/play.mjs       # random clicks, hidden information, the quest menu
python3 -I tools/audit/audit_counts.py                # audit rows by status (--check against the README)
python3 -I vendor/extract_tts.py --check              # the generator reproduces src/data/ and public/tiles/
python3 -I vendor/extract_tts.py --review <dir>       # draws every quest's Zones, doors and tokens over its tiles
```

Chromium and Playwright are installed in the environment (`require('playwright')`); do not run `playwright install`.
Port 5199 is often taken by another game's harness; use 5241 (or another) and pass it as `BASE`.

## Standing rules

- **Every change adds a line to `CHANGELOG.md`** under Unreleased, in the same pull request: what a player would
  notice, with the rule number where a rule changed. On release the lines move under that day's date.
- **Never force-push.** If a branch has diverged from its remote, merge.
- **A rules change needs a test** that names the rule (page, Skill, card or quest), and the row for it in
  `docs/rules-audit/` is updated in the same change. Recount with `tools/audit/audit_counts.py` and keep the table in
  the audit README matching (`--check`).
- **Read the rule before writing code.** Where the text is ambiguous, take the reading closest to the words, write it
  in the audit README as a numbered question for the owner (ZBP-n), and carry on. Do not change the game to match an
  example that contradicts the rulebook. Never invent card texts: read the card face in the save.
- **Checks go in the command layer**, not only on the screen: online, any command can be sent by hand. Hidden
  information (the decks' order, the colours of face-down Objectives, what an unopened Vault holds) is removed in
  `viewFor`.
- **Randomness is an input.** No `Math.random` in `src/rules/` or in a command handler; the caller passes `random`.
- **Do not edit generated data by hand.** Change the generator or its hand table in `vendor/`, and see that the
  generator reproduces the stored files (`--check`).
- **Never trust a map detector without a picture.** Draw the result over the tiles and look (`--review`); write
  conclusions into `tools/mapwork/FIELD-NOTES.md`.
- **No throwaway test files under `src/`**; use `tools/probes/`. No `__pycache__`, `dist`, screenshots or check
  pictures committed; never the save or a rulebook.
- **See every change working in the browser** (`tools/browser/`), and look at the screenshots.
- **Open a draft pull request, mark it ready, and merge it once it is green**; then release the game to the site (see the
  working agreement).
- Keep the players' game logs and anyone's email address out of the repository (use `@example.com`). No AI model
  names or IDs in commits, code or docs.
