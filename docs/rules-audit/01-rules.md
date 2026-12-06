# 01: the rules (rulebook pp. 3-37)

Pages are those of the "Rules and Quests" book (First Edition, January 2016). "Where" names the module that carries
the rule and the test that shows it; the random-play probe (`tools/probes/random-play.test.ts`) exercises all of them.

| Rule | Page | Status | Where | Notes |
|---|---|---|---|---|
| Components: 35 Walkers, 14 Fatties, 14 Runners, 1 Abomination, 1 Necromancer; card and token counts | 3-4 | Implemented | `rules/data.ts` (`MINIATURES`); card counts from the save (`vendor/extract_tts.py`) | The save's decks were counted; they match the list on p. 4 |
| Get Medieval! (the story) | 5 | N/A | | |
| Setup 1-2: the quest's tiles, doors, Objectives, Spawn Zones, Exit and starting Zone | 6 | Implemented | `vendor/extract_tts.py`, `src/data/quests.json`; `map.test.ts` | The layouts are read from the owner's save; see `tools/mapwork/FIELD-NOTES.md` |
| Setup 3: Vault artifacts set aside, placed at random as the quest says | 6, 37 | Implemented | `session.ts` `newGame`; `quest.test.ts` (Q10) | |
| Setup 4: players choose Survivors and share them out | 6 | Implemented | `session.ts` (`seats`, `owners`); `server.test.ts` | Any number of seats from 1 to 6 |
| Setup 5: dashboards at 0 experience, Blue Skill, 3 Actions | 7 | Implemented | `session.ts` `newGame` | |
| Setup 6: the Equipment and Zombie decks shuffled (Necromancer cards left out where the quest says) | 7 | Implemented | `session.ts`; `quest.test.ts` | Shuffles are inputs (`random`) |
| Setup 7: the Starting Equipment shared as the team decides | 7 | Implemented | `session.ts` (`starting`) | The harness uses a fixed deal |
| Setup 8: first player, Survivors in the starting Zone | 7 | Implemented | `session.ts` | |
| A Game Round: Players' Phase, Zombies' Phase, End Phase | 8 | Implemented | `zombies.ts` `advanceTurn`, `endPhase` | |
| Players' Phase: from the first player on, each player's Survivors take their Turns one at a time | 8, 19 | Implemented | `session.ts`, `zombies.ts` `advanceTurn`; `actions.test.ts` | |
| End Phase: Noise tokens removed, the first player passes on | 8 | Implemented | `zombies.ts` `endPhase`; `skills.test.ts` | |
| Winning: the quest's Objectives; losing: all Survivors eliminated, or the quest's conditions | 8 | Implemented | `quest.ts` `checkEnd`; `quest.test.ts`, `zombies.test.ts` | ZBP-6 |
| Useful definitions: Actors, Zones (street and building), rooms | 9 | Implemented | `rules/map.ts`; `map.test.ts` | One street Zone per cell (ZBP-3); rooms on two tiles are separate Zones, joined by the doorways beside the tiles' corners (ZBP-11) |
| Line of Sight in the streets: straight lines to a wall or closed door | 10 | Implemented | `rules/map.ts` `sight`; `map.test.ts` | |
| Line of Sight in buildings: Zones sharing an opening or an open door, one Zone away; out through an open door | 10 | Implemented | `rules/map.ts` `sight`; `map.test.ts` | |
| Movement: Zones sharing an edge or an open door; no diagonals; walls and closed doors block | 11 | Implemented | `rules/map.ts` `openNeighbours`; `map.test.ts` | Railings between street Zones are walls |
| Reading an Equipment card: Hand, Body, Backpack symbols; Dual | 12 | Implemented | `vendor/equipment.json`, `rules/data.ts`; `actions.test.ts` | Read by eye from the card faces in the save |
| Melee weapons (Range 0), Ranged weapons, Combat spells; both kinds on one card | 12-13 | Implemented | `actions.ts` `attack`; `skills.test.ts` (Orcish Crossbow) | Axe: ZBP-1 |
| Door-opening symbol: roll needed, or none | 13 | Implemented | `actions.ts` `openDoor`; `actions.test.ts` | |
| Noisy and silent symbols | 13 | Implemented | `actions.ts`; `actions.test.ts` | Enchantments carry the noisy bell on their faces |
| Combat characteristics: Range, Dice, Accuracy, Damage | 14 | Implemented | `actions.ts` `attack` | Hand Crossbow: ZBP-2 |
| Noise: a noisy Action leaves a token; each Survivor counts as one | 15 | Implemented | `core.ts` `noiseAt`; `zombies.test.ts` | |
| Experience: 1 per Walker, Fatty, Runner, 5 per Abomination and Necromancer; Danger Levels at 7, 19, 43 | 16, 18 | Implemented | `core.ts` `gainXp`; `actions.test.ts` | |
| Skills: Yellow +1 Action, Orange and Red chosen by the player, usable at once | 16 | Implemented | `core.ts` `gainSkill`, `session.ts` `skill`; `actions.test.ts` | |
| Inventory: two Hands, Body (armour or the card listed on the ID card), five Backpack slots | 17 | Implemented | `core.ts`, `actions.ts` `checkLayout`; `actions.test.ts` | |
| Discarding at any time, for free | 17 | Implemented | `actions.ts` `discardCard` | Also off Turn: `discard` is not an Action |
| Walker, Fatty, Runner, Abomination, Necromancer: Damage to kill, Actions, experience | 18 | Implemented | `rules/data.ts` `ZOMBIE_STATS`; `actions.test.ts` | |
| Three Actions per Turn; one Survivor's Turn at a time | 19 | Implemented | `actions.ts` `spend`; `actions.test.ts` | |
| Move: one Zone; one more Action per Zombie in the Zone left | 19 | Implemented | `actions.ts` `move`; `actions.test.ts` | |
| Search: building Zone without Zombies, once per Turn, one card; Aaahh!! | 19 | Implemented | `actions.ts` `search`; `actions.test.ts` | Torch: two cards (card face) |
| Open a door with door-opening Equipment; noisy where marked | 19 | Implemented | `actions.ts` `openDoor`; `actions.test.ts` | |
| Spawning in buildings: the first opening spawns in each of its Zones; buildings open at the start never spawn | 20 | Implemented | `zombies.ts` `revealBuilding`; `actions.test.ts` | The order of the Zones is the player's (`order`) |
| Reorganize / Trade: one Action; free after a Search or a card taken | 20 | Implemented | `actions.ts` `arrange`, `trade`; `actions.test.ts` | |
| Combat Actions: Melee, Ranged, Magic | 21, 32-35 | Implemented | `actions.ts` `attack` | |
| Enchantment Action: a target in sight, the caster may target himself, once per Turn per card | 22 | Implemented | `actions.ts` `enchant`; `actions.test.ts`, `skills.test.ts` | |
| Take or activate an Objective | 22 | Implemented | `actions.ts` `takeObjective`; `actions.test.ts` | |
| Make some Noise! | 22 | Implemented | `actions.ts` `makeNoise` | |
| Do nothing: the Turn ends, Actions left are lost | 22 | Implemented | `session.ts` `end` | |
| Activation: all Attacks, then all Moves; each Zombie one or the other | 23 | Implemented | `zombies.ts` `attack`, `move`; `zombies.test.ts` | |
| Attack: one Wound per Zombie, shared as the players prefer; Feeding Frenzy | 23 | Implemented | `zombies.ts` `wounds`, `session.ts` `wounds`; `zombies.test.ts` | Who decides: ZBP-9 |
| A Survivor with 3 Wounds is eliminated and his Equipment discarded | 23 | Implemented | `core.ts` `wound`; `zombies.test.ts` | |
| Armor rolls; a Shield gives 4+ without armour or re-rolls the armour's roll once | 23 | Partial | `zombies.ts` `armorFor`; `zombies.test.ts`, `skills.test.ts` | With armour worse than 4+ the game takes the Shield's value (no re-roll); the rule lets the player choose (ZBP-18) |
| Abominations' Wounds and Dragon Fire cannot be prevented by Armor | 23 | Implemented | `zombies.ts`, `actions.ts`; `zombies.test.ts` | |
| Move: toward the noisiest Zone with Survivors in sight, else the noisiest Zone | 24 | Implemented | `zombies.ts` `destinations`; `zombies.test.ts` | |
| Move by the shortest path; with no open path, as if doors were open, locked doors excepted | 24 | Implemented | `zombies.ts` `firstSteps`; `zombies.test.ts` | ZBP-7 |
| Splitting: equal routes or equal noise split groups evenly, Zombies added while miniatures last | 24 | Implemented | `zombies.ts` `move`; `zombies.test.ts` | |
| Splitting special cases: Abominations and Necromancers never split, the players decide their way and the uneven groups' | 24 | Partial | `zombies.ts` `move` | They never split; the players' choice of way is made for them (ZBP-14) |
| Runners: two Actions, the second after everyone's first | 25 | Implemented | `zombies.ts`; `zombies.test.ts` | |
| Spawn Step: each Spawn Zone in turn, always from the same one, clockwise | 25 | Implemented | `zombies.ts` `sortSpawns`, `spawn` | ZBP-5 |
| The card's line for the Danger Level of the most experienced Survivor still in the game | 25 | Implemented | `zombies.ts`; `zombies.test.ts` | |
| Coloured Spawn Zones: inactive until the quest wakes them | 26 | Implemented | `zombies.ts`, `actions.ts` `takeObjective`; `actions.test.ts` | |
| Extra Activation cards: nothing at Blue, else all of the type activate | 26 | Implemented | `zombies.ts`; `zombies.test.ts` | |
| Double Spawn cards: nothing here, two cards for the next Zone (or building Zone) | 26-27 | Implemented | `zombies.ts`; `zombies.test.ts` | |
| Running out of miniatures: those left are placed, then all of the type activate | 28 | Implemented | `zombies.ts` `place`; `zombies.test.ts` | |
| Necromancer: comes with a Necromancer Spawn token and a spawn there; the token spawns from then on | 29 | Implemented | `zombies.ts` `necromancerAppears`; `zombies.test.ts` | |
| Each further Necromancer card gives every Necromancer on the board an extra Activation | 29 | Implemented | `zombies.ts`; `zombies.test.ts` | |
| A Necromancer with nobody to attack moves toward the nearest Spawn Zone other than his entry | 29 | Partial | `zombies.ts` `move`; `zombies.test.ts` | Two at the same distance: "choose one" is made for the players (ZBP-14) |
| The game is lost if a Necromancer escapes with 6 Spawn tokens on the board | 29 | Implemented | `zombies.ts` `escapeNecromancer` | |
| He escapes on activating in his escape Zone; his token becomes a standard one | 30 | Implemented | `zombies.ts`; `zombies.test.ts` | |
| Killing him: the players remove a Spawn Zone; his token, if left, becomes standard | 30 | Implemented | `zombies.ts`, `session.ts` `removeSpawn`; `zombies.test.ts` | |
| All Spawn tokens in one Zone: a Necromancer still brings his own token, but flees as soon as he activates | 30 | Implemented | `zombies.ts` `attack`; `zombies.test.ts` | Matters in Q9 |
| Necromancer Cabals (the Special Guest Necromancers) | 31 | N/A | | Needs boxes sold separately: phase 2 (`05-later.md`) |
| Dual weapons: two identical Dual weapons in Hand strike in one Action | 32 | Implemented | `actions.ts` `attack`; `actions.test.ts` | |
| Melee Action: Range 0, the player divides the hits freely; no Friendly Fire | 33 | Implemented | `actions.ts` `assign`; `actions.test.ts`, `skills.test.ts` | |
| Ranged Action: a Zone in sight within Range; Actors between are ignored | 33 | Implemented | `actions.ts` `attack`; `actions.test.ts` | |
| Targeting Priority Order: Walker, Fatty or Abomination (shooter's choice), Runner, Necromancer | 34 | Implemented | `actions.ts` `assign`; `actions.test.ts` | |
| Friendly Fire: misses hit the other Survivors in the target Zone, assigned at will; Armor rolls; Damage per hit | 34 | Implemented | `actions.ts` `friendlyFire`; `actions.test.ts` | |
| Reloadable weapons: one shot until reloaded (an Action); reloaded for free in the End Phase | 34-35 | Implemented | `actions.ts` `reload`, `zombies.ts` `endPhase`; `actions.test.ts` | |
| Magic Action: as a Ranged Action, with Combat spells | 35 | Implemented | `actions.ts` `attack`; `skills.test.ts` | |
| Dragon Bile: thrown at Range 0-1; Dragon Fire with a Torch kills every Actor in the Zone, the thrower earns the experience | 35 | Implemented | `actions.ts` `throwBile`, `ignite`; `actions.test.ts` | |
| Vault doors open like doors; a Vault is a building Zone joined to its doors, out of sight; no Search, no spawn | 36 | Implemented | `rules/map.ts`, `actions.ts`; `map.test.ts`, `actions.test.ts` | |
| A Vault door can be opened from inside its Vault | 36 | Implemented | `actions.ts` `openDoor` | |
| Vault artifacts: an Action takes one; not a Search, so again for more | 37 | Implemented | `actions.ts` `takeArtifact`; `skills.test.ts` | What a Vault holds stays hidden until one of its doors opens (ZBP-17) |
| Playing with 7+ Survivors | 37 | N/A | | The box has six Survivors; more come from expansions (phase 2) |
