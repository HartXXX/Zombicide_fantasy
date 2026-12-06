# Rules audit

One row per rule of the core box's rulebook, per Skill a Survivor of the box can have, per card and per quest, each
with a status, the code and tests that carry it, and what is missing. Written on 2026-12-06 against the code of that
day.

- [01-rules.md](01-rules.md): the rules, pp. 3-37.
- [02-skills.md](02-skills.md): the six Survivors and their Skills, pp. 16 and 51-55.
- [03-cards.md](03-cards.md): the Equipment, Vault and Zombie cards.
- [04-quests.md](04-quests.md): the tutorial and the ten quests, pp. 38-50.
- [05-later.md](05-later.md): what the owner's save carries beyond the core box (phase 2).

Statuses:

- **Implemented**: the command layer enforces it (or carries it out).
- **Partial**: some cases; the row says which are not.
- **Missing**: nothing yet.
- **N/A**: nothing to enforce.

Count with `python3 -I tools/audit/audit_counts.py` (and `--check` to compare with this table).

| File | Implemented | Partial | Missing | N/A | Rows |
|---|---|---|---|---|---|
| [01](01-rules.md) | 69 | 3 | 0 | 3 | 75 |
| [02](02-skills.md) | 27 | 0 | 0 | 1 | 28 |
| [03](03-cards.md) | 27 | 1 | 0 | 0 | 28 |
| [04](04-quests.md) | 22 | 0 | 0 | 0 | 22 |
| [05](05-later.md) | 0 | 0 | 14 | 0 | 14 |
| **All** | **145** | **4** | **14** | **4** | **167** |

The core box (01 to 04) has four Partial rows, all choices the rules leave to the players that the game makes for
them: the way an Abomination goes when the Zombies split, which of two equally near Spawn Zones a Necromancer heads
for, which uneven group gets the last reinforcement (ZBP-14), and the Shield's value against a worse armour (ZBP-18).
Rows without a test of their own are carried by the random-play probe (`tools/probes/random-play.test.ts`), which
plays every quest with 1 to 6 Survivors over 1 to 3 seats to its end, accepts every choice it is offered, checks that
every miniature, card and Spawn token is accounted for and that no view shows the decks' order, the face-down
Objectives' colours or an unopened Vault.

## What the game was built from

The edition is CMON's *Zombicide: Black Plague* (2015), the core box only.

- **The rules**: the "Rules and Quests" book, First Edition, January 2016 (56 pages, made 2016-01-04, sha256
  `9b15c2b0d1fc40de…`), linked from the owner's Tabletop Simulator save (its `PDFUrl`
  `…/ugc/1854934661328495421/…`). Downloaded into the git-ignored `rules/`; not kept in the repository.
- **The quest maps**: the same book's pp. 38-50, and the save's quest pages (11 pictures, made 2020-04-14, sha256
  `7be7b241d76ed0e1…`), against which the layouts were checked.
- **The layouts**: the owner's save (`vendor/tts/cache/zombicide-fantasy-tts.json`, git-ignored): each quest's bag
  (`SET_M00` to `SET_M10`) places tiles, doors, Objectives, Spawn Zones, Vault doors, the Exit and the starting Zone.
  `vendor/extract_tts.py` reads them; the tiles' rooms and walls are a hand table read from the tile pictures
  (`vendor/tiles.json`, `tools/mapwork/FIELD-NOTES.md`).
- **The cards and the Survivors**: the faces of the save's decks (Equipment, Starting Equipment, Vault, Spawn) and its
  six ID cards, read by eye into `vendor/equipment.json`, `vendor/spawn_cards.json` and `vendor/survivors.json`.
  Card texts are paraphrased; where a face and the rulebook disagree the rulebook is followed (ZBP-1, ZBP-2).

The save also links two Green Horde reference sheets (the enemy reference and the Skills, 2018-2020); they were not
used, Green Horde being phase 2.

What could not be got: BoardGameGeek's files (blocked from here); CMON's errata or FAQ for the core box (none was
found linked from the save); a rulebook text for the Aaahh!!, Torch, food and Enchantment cards beyond what the card
faces print, so the faces were followed.

## Readings for the owner

Where the text is ambiguous the game takes the reading closest to the words. Each is listed here as a question; code
comments and audit rows refer to them by number.

1. **ZBP-1 (p. 14)** The Axe's face prints Range 0-1; the rulebook's table shows Range 0 ("Melee only"). The game
   gives it Range 0.
2. **ZBP-2 (pp. 33-34)** The Hand Crossbow's face prints Range 0-3; the rulebook's examples use Range 0-1. The game
   gives it 0-1.
3. **ZBP-3 (p. 9)** A street Zone ends at "linear markings" and tile edges; the markings on these tiles fall on
   the cell lines, so every street cell is read as its own Zone.
4. **ZBP-4 (tile 8R)** The wall between 8R's rooms A and C stands a little below the cell line in the picture; it is
   read on the cell line.
5. **ZBP-5 (p. 25)** "Always begin with the same Spawn Zone and continue clockwise": the game begins with the Spawn
   Zone nearest twelve o'clock around the board's centre.
6. **ZBP-6 (pp. 38, 43-46)** A quest that needs every Survivor to escape (Q0, Q5, Q6, Q7) or every starting Survivor
   in the Vault (Q4) is lost as soon as a Survivor dies.
7. **ZBP-7 (p. 24)** Zombies with no open path move as if doors were open, but do not pass through a closed door:
   they stop beside it. Locked doors are no path at all.
8. **ZBP-8 (p. 52)** Bloodlust: Melee costs one Action, with no extra Actions for Zombies in the Zone left.
9. **ZBP-9 (p. 23)** "Survivors in the Zone share the Wounds in any way the players prefer": the decision is put to
   the seat with the most Survivors in the Zone (the lowest seat on a tie).
10. **ZBP-10 (cards)** Food cards (Apples, Salted Meat, Water) can be discarded at any time, for free, for 1
    experience point, as their faces say; no Action.
11. **ZBP-11 (p. 9)** Each tile's border has a doorway beside every corner; where two tiles meet, rooms on both sides
    of such a doorway are joined by an opening but stay separate Zones.
12. **ZBP-12 (p. 53)** Roll 6: +1 die counts natural 6s, before +1 to dice roll is added.
13. **ZBP-13 (pp. 52-53)** Barbarian and Iron rain replace the Dice number of each weapon used, so two Dual weapons
    roll twice the Zombies in the Zone.
14. **ZBP-14 (pp. 24, 29)** Where the players decide a Zombie's way (an Abomination or a Necromancer that does not
    split, two equally near escape Zones, the uneven groups of a split), the game takes the lowest-numbered Zone.
15. **ZBP-15 (p. 47)** Q8's "both Vault weapons" are the two Vault artifacts of the violet Vault, not the Dragon Bile
    and Torch of the yellow one.
16. **ZBP-16 (pp. 45, 49)** 6R's walled central building (Q6, Q10) has no door on the maps or in the save, and Q10's
    north-eastern building has none "on purpose": neither can be entered.
17. **ZBP-17 (p. 37)** The Vault artifacts are face down: which cards a Vault holds is hidden from every player until
    one of its doors is opened.
18. **ZBP-18 (p. 23)** With armour worse than 4+, the Shield's own 4+ is used (without a re-roll); the rule lets the
    player choose, and the game does not ask yet.

## What is open

- The four Partial rows above: the players' choices of way and the Shield's value are made for them.
- Phase 2 (`05-later.md`): the expansions, the Cabals and 7+ Survivors.
