# 02: the Survivors and their Skills (rulebook pp. 16, 51-55)

The six Survivors' ID cards were read by eye from the owner's save (`vendor/survivors.json`). One row per Skill that a
Survivor of the box can have; the rulebook's list also holds Skills for other boxes (last row).

| Skill | Page | Status | Where | Notes |
|---|---|---|---|---|
| The six ID cards: Blue Skill, Yellow +1 Action, Orange one of two, Red one of three; the Body card | 16-17 | Implemented | `vendor/survivors.json`, `core.ts` `gainSkill`; `actions.test.ts` | Ann, Baldric, Clovis, Nelly, Samson, Silas |
| +1 Action | 51 | Implemented | `core.ts` `actionLimit`; `actions.test.ts` | Usable in the Turn it is gained |
| +1 Damage: Melee | 51 | Implemented | `actions.ts` `attack`; `actions.test.ts`, `quest.test.ts` | |
| +1 die: Combat | 51 | Implemented | `actions.ts` `attack`; `skills.test.ts` | Per weapon used |
| +1 die: Magic | 51 | Implemented | `actions.ts` `attack` | Same code as +1 die: Combat |
| +1 die: Melee | 51 | Implemented | `actions.ts` `attack`; `actions.test.ts` | Clovis's Blue Skill |
| +1 die: Ranged | 51 | Implemented | `actions.ts` `attack` | Same code as +1 die: Combat |
| +1 free Combat Action | 51 | Implemented | `actions.ts` `spend`; `skills.test.ts` | |
| +1 to dice roll: Combat | 51 | Implemented | `actions.ts` `attack` | Never above 6 |
| +1 to dice roll: Melee | 51 | Implemented | `actions.ts` `attack` | |
| +1 to dice roll: Ranged | 51 | Implemented | `actions.ts` `attack`; `skills.test.ts` | Silas's Blue Skill |
| +1 free Magic Action | 52 | Implemented | `actions.ts` `spend` | |
| +1 free Melee Action | 52 | Implemented | `actions.ts` `spend` | |
| +1 free Move Action | 52 | Implemented | `actions.ts` `spend`; `actions.test.ts` | Nelly's Blue Skill |
| +1 free Ranged Action | 52 | Implemented | `actions.ts` `spend` | |
| Barbarian | 52 | Implemented | `actions.ts` `attack` (`substitute`); `skills.test.ts` | ZBP-13 |
| Bloodlust: Melee | 52 | Implemented | `actions.ts` `bloodlust`; `skills.test.ts` | ZBP-8 |
| Hit & run | 52 | Implemented | `actions.ts` `finishAttack`, `spend`; `skills.test.ts` | |
| Iron hide | 53 | Implemented | `zombies.ts` `armorFor`; `skills.test.ts` | |
| Iron rain | 53 | Implemented | `actions.ts` `attack` (`substitute`); `skills.test.ts` | ZBP-13 |
| Point-blank | 53 | Implemented | `actions.ts` `attack`, `assign`; `actions.test.ts` | |
| Roll 6: +1 die Combat | 53 | Implemented | `actions.ts` `finishAttack`; `skills.test.ts` | After any re-roll; may be declined (`roll6: false`); ZBP-12 |
| Rotten (the effect Invisibility gives) | 54 | Implemented | `core.ts` `targets`, `noiseAt`; `skills.test.ts` | No Survivor has the Skill itself |
| Slippery | 54 | Implemented | `actions.ts` `move`; `actions.test.ts` | |
| Spellbook | 54 | Implemented | `core.ts` `inHand`; `skills.test.ts` | |
| Spellcaster | 54 | Implemented | `actions.ts` `spend`; `actions.test.ts` | Baldric's Blue Skill |
| Swordmaster | 54 | Implemented | `actions.ts` `attack`; `skills.test.ts`, `actions.test.ts` | |
| The other Skills of the list (Ambidextrous, Blitz, Lucky, Tactician and the rest) | 51-55 | N/A | | No Survivor of this box has them: phase 2, with the Survivors that do |
