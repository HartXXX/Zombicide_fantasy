# 04: the quests (rulebook pp. 38-50)

Each quest's tiles, doors, Objectives, Spawn Zones, Vault doors, Exit and starting Zone come from the owner's save
(the bags `SET_M00` to `SET_M10`), checked against the rulebook's maps; its special rules are paraphrased in
`vendor/quests.json`. The probe plays every quest to its end; `quest.test.ts` plays several to a win and a loss.

| Rule | Page | Status | Where | Notes |
|---|---|---|---|---|
| Q0 Danse Macabre: layout (9R, 4V), the Exit, a Walker, a Fatty and a Runner at the start | 38-39 | Implemented | `src/data/quests.json`; `map.test.ts` | The doorway between 4V's room and 9R's street (ZBP-11) |
| Q0: Necromancer cards out; Abominations read as Fatties; the green Objective hidden among the red | 38 | Implemented | `session.ts`, `zombies.ts`; `quest.test.ts` | |
| Q0: the blue and green doors wait for their Objectives; the green Spawn Zone sleeps until the green Objective | 38 | Implemented | `quest.ts` `isLocked`; `quest.test.ts`, `actions.test.ts` | |
| Q0: won when every Survivor escapes through the Exit (no Zombie there, at the end of a Turn) | 38 | Implemented | `session.ts` `end`; `quest.test.ts` (a win by commands, a loss) | ZBP-6; `tools/browser/tutorial.mjs` wins it by clicks |
| Q1 Big Game Hunting: the blue Objective brings a Necromancer, else an Abomination, else nothing | 40 | Implemented | `actions.ts` `takeObjective`; `quest.test.ts` | |
| Q1: won with an Abomination and a Necromancer killed and every Objective taken | 40 | Implemented | `quest.ts`; `quest.test.ts` | |
| Q2 The Black Book: blue and green doors, the green Spawn Zone, a Vault artifact in each Vault | 41 | Implemented | `quest.ts`; `server.test.ts` | |
| Q2: won with the Objective of the central building (8R), both Vault artifacts, a Survivor at Red | 41 | Implemented | `quest.ts` (`objectiveOnTile`, `artifacts`, `danger`) | |
| Q3 The Shepherds: the blue and green Objectives spawn Zombies in their Zone at once | 42 | Implemented | `actions.ts` `takeObjective` | |
| Q3: won with every Objective taken | 42 | Implemented | `quest.ts` | |
| Q4 Famine: six Survivors; the yellow Vault's doors wait for the blue Objective | 43 | Implemented | `session.ts` (`exactSurvivors`), `quest.ts`; `quest.test.ts` | |
| Q4: first the six food cards in the team's inventories, then all starting Survivors in the yellow Vault at an End Phase, without Zombies | 43 | Implemented | `quest.ts` (`food`, `inVault`); `quest.test.ts` | Food counts only while carried by Survivors on the board |
| Q5 The Commandry: blue and green doors; won when every Survivor escapes | 44 | Implemented | `quest.ts` | ZBP-6 |
| Q6 In Caligine Abditus: two Vault artifacts in the yellow Vault; blue and green doors; won when every Survivor escapes | 45 | Implemented | `quest.ts` | 6R's walled central building cannot be entered (ZBP-16); ZBP-6 |
| Q7 Dead Trail: the violet Vault waits for blue, the yellow for green | 46 | Implemented | `quest.ts` `isLocked` | |
| Q7: every Objective and both Vault artifacts, in any order, then every Survivor escapes | 46 | Implemented | `quest.ts` (stages) | ZBP-6 |
| Q8 The Evil Temple: Dragon Bile and Torch set aside, one of each in the yellow Vault; two artifacts in the violet; an Abomination at the start; Vaults wait for blue and green | 47 | Implemented | `session.ts`, `quest.ts` | |
| Q8: won with both Vault weapons taken and the Abomination killed | 47 | Implemented | `quest.ts` (`artifacts`, `kill`) | The Vault weapons are the two Vault artifacts (ZBP-15) |
| Q9 The Hellhole: each Objective also gives a Dragon Bile card from the deck (or the discard pile), then the deck is shuffled | 48 | Implemented | `actions.ts` `takeObjective` | |
| Q9: first every Spawn Zone in the Hellhole (1V's marked Zone), then a Dragon Fire in it | 48 | Implemented | `quest.ts` (`spawnsIn`, `dragonFireIn`); `quest.test.ts` | Spawn Zones gather by killing Necromancers (p. 30) |
| Q10 Trial by Fire: the four Dragon Biles in the violet Vault, which waits for every Objective; an Abomination at the start | 49 | Implemented | `session.ts`, `quest.ts`; `quest.test.ts` | |
| Q10: the blue Objective gives a random Vault artifact; won when the Abomination dies | 49 | Implemented | `actions.ts` `takeObjective`; `quest.test.ts` | The doorless north-eastern building and 6R's walled one cannot be entered (ZBP-16) |
