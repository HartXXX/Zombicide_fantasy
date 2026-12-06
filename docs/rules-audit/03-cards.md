# 03: the cards

The Equipment, Starting Equipment, Vault and Zombie cards, read by eye from their faces in the owner's save
(`vendor/equipment.json`, `vendor/spawn_cards.json`); the counts come from the save's decks. Texts are paraphrased.
A Starting Equipment card plays as the card of the same name.

| Card | Page | Status | Where | Notes |
|---|---|---|---|---|
| Aaahh!! (4): a Walker in the Zone searched | 19 | Implemented | `actions.ts` `search`; `actions.test.ts` | |
| Apples, Salted Meat, Water (2 each): food | 43 | Implemented | `actions.ts` `eat`; `skills.test.ts`, `quest.test.ts` | Discarded for 1 experience point, free (ZBP-10); counted by Q4 |
| Axe (2): Melee, Dual, opens doors without a roll (noisy) | 14 | Implemented | `vendor/equipment.json` | Range 0 (ZBP-1) |
| Chainmail Armor (2), Leather Armor (2), Plate Armor (1): Body, Armor 4+, 5+, 3+ | 23 | Implemented | `zombies.ts` `armorFor`; `zombies.test.ts`, `skills.test.ts` | |
| Crossbow (2): Ranged 1-3, Bolts | 33-34 | Implemented | `actions.test.ts` | |
| Dagger (4, and on Ann's and Nelly's Body): Melee, Dual; +1 die with another Melee weapon | 32 | Implemented | `actions.ts` `attack`; `actions.test.ts` | |
| Death Strike (2), Fireball (2), Lightning Bolt (2), Mana Blast (1 + 1 Starting): Combat spells, Dual, noisy | 35 | Implemented | `actions.ts` `attack`; `skills.test.ts` | |
| Dragon Bile (4): thrown at Range 0-1 | 35 | Implemented | `actions.ts` `throwBile`; `actions.test.ts` | Set aside or moved by Q8, Q9, Q10 |
| Great Sword (2): Melee 5 dice, opens doors on 5+ | 14 | Implemented | `skills.test.ts` | |
| Hammer (1 + 1 Starting): Melee Damage 2, Dual, opens doors | 14 | Implemented | `actions.test.ts` | |
| Hand Crossbow (2): Ranged, Dual, Bolts, reload | 33-35 | Implemented | `actions.test.ts` | Range 0-1 (ZBP-2) |
| Healing (1): Enchantment, a Survivor in sight recovers a Wound | 22 | Implemented | `actions.ts` `enchant`; `actions.test.ts` | |
| Invisibility (1): Enchantment, a Survivor in sight is ignored as if Rotten until the end of the Round | 22, 54 | Implemented | `actions.ts` `enchant`; `skills.test.ts` | Lost on attacking or making Noise |
| Longbow (2): Ranged 1-3, Arrows | 33 | Implemented | `actions.test.ts` | |
| Plenty Of Arrows (3), Plenty Of Bolts (3): Backpack; re-roll a Ranged Action with an Arrows or Bolts weapon | 17 | Implemented | `actions.ts` `answerReroll`; `actions.test.ts` | |
| Repeating Crossbow (2): Ranged 0-1, 3 dice, Dual, Bolts | 33 | Implemented | `actions.test.ts` | |
| Repulse (1): Enchantment, the Zombies of a Zone in sight pushed one Zone farther | 22 | Implemented | `actions.ts` `enchant`; `skills.test.ts` | |
| Shield (2, and on Clovis's and Samson's Body): Armor 4+ or a re-roll of the armour's | 23 | Partial | `zombies.ts` `armorFor`; `zombies.test.ts` | ZBP-18 |
| Short Bow (1 + 1 Starting): Ranged 0-1, Arrows | 33 | Implemented | `actions.test.ts` | |
| Short Sword (1 + 3 Starting), Sword (2, and on Baldric's and Silas's Body): Melee, Dual, open doors on 4+ | 14 | Implemented | `actions.test.ts` | |
| Speed (1): Enchantment, a Survivor in a Zone without Zombies moves up to 2 Zones for free | 22 | Implemented | `actions.ts` `enchant`; `skills.test.ts` | |
| Torch (4): two cards when Searching; discarded to set fire to a Dragon Bile at Range 0-1 | 35 | Implemented | `actions.ts` `search`, `ignite`; `actions.test.ts`, `skills.test.ts` | |
| Vault: Inferno: Combat spell 4 dice, Damage 2 | 37 | Implemented | `vendor/equipment.json`; `skills.test.ts` | |
| Vault: Orcish Crossbow: Melee and Ranged (reload) | 13, 37 | Implemented | `skills.test.ts` | |
| Zombie cards: spawn lines for Blue, Yellow, Orange, Red (36) | 25 | Implemented | `zombies.ts` `spawn`; `zombies.test.ts` | |
| Zombie cards: Double Spawn (8) | 26-27 | Implemented | `zombies.ts` `spawn`; `zombies.test.ts` | |
| Zombie cards: Extra Activation (4) | 26 | Implemented | `zombies.ts` `spawn`; `zombies.test.ts` | |
| Zombie cards: Necromancer! (6) | 29 | Implemented | `zombies.ts` `necromancerAppears`; `zombies.test.ts` | Left out of Q0's deck |
