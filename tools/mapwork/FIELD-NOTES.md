# Field notes: reading the Black Plague map out of the TTS save

What was learnt by looking at pictures, so the next reader does not have to find it again. Draw everything with
`python3 -I vendor/extract_tts.py --review <dir>` and look.

## Where things are in the save

- The quests are the bags `SET_M00`..`SET_M10` inside the object `Black  Plague Missions` (two spaces). The objects in
  a bag all carry the same dummy transform; their real places are in the bag's Lua script, one line per object:
  `--GUID,x,y,z,rotX,rotY,rotZ`.
- A tile is a `Custom_Tile` nicknamed after its side (`9R`). Both faces carry the same picture. Tiles sit 17.94 units
  apart; a cell is a third of that.
- Doors are models `Door - Closed` / `Door - Open`; their colour is the `ColorDiffuse` (red = an ordinary door, blue,
  green). Vault doors are tokens `Yellow Vault Door` / `Purple Vault Door` standing inside a Zone; the Vault rooms
  (`... Vault Room`) lie off the board. Spawn Zones, Objectives, the Exit and `Start Players HERE` are tokens; Zombies
  are models named after their type. `Health Token` (Q2) and the tutorial text tokens (Q0) are ignored.
- 2V is in no quest bag; its picture is the back of tile `2` in the Black Plague tile bag.

## Turning the tiles

- The pictures stand upside down against their tiles, and TTS turns a tile clockwise as seen from above. The picture
  is therefore turned `(2 - rotY/90) mod 4` quarter turns counter-clockwise. Found by matching every tile of the
  eleven quests against the rulebook's maps (grey-level correlation of the four turns, then looked at side by side):
  with this rule all 59 tiles agree except Q4's, whose rulebook map is printed cropped, so the match is weak there;
  Q4's doors all fall on walls with this rule.
- A first guess (counter-clockwise, no flip) agreed for odd turns only, which is how the rule was found: every
  disagreement was exactly a half turn, and only for turns 0 and 2.
- The flip (rotZ = 180) changes nothing, as both faces carry the same picture.

## Zones on a tile

- `vendor/tiles.json` reads each side as a 3x3 grid of cells. Every street cell is its own Zone (the linear markings
  on these tiles fall on the cell lines; ZBP-3). Building rooms are letters; `openings` are gaps in a wall between two
  rooms.
- 8R: the wall between rooms A and C stands a little below the cell line (about 0.46 of the tile's height); it is
  read on the cell line.
- A door token may close a doorway the table reads as an opening (Q0 closes the doorway between 9R's rooms C and D).
- Spawn tokens stand half off the board's edge: they mark the edge cell they touch.
- Doors are oriented by their turn, not by the nearest cell line: Q10's door into the north of 9V's east building
  stands 0.38 of a cell from its wall in the save, nearer the wrong line.
- Vault doors may stand in a street Zone (Q7, both violet doors, as in the rulebook's map).
- The generator refuses a door in the street, a door inside a Zone, a door off any wall, a coloured door or Spawn Zone
  the quest's table does not explain, and Vault doors that do not match the table's Vaults.

## Cards

- The card faces were read from the deck sheets in the save. Two faces disagree with the rulebook: the Axe prints
  Range 0-1 (rulebook p. 14: Range 0, "Melee only"; ZBP-1) and the Hand Crossbow prints Range 0-3 (rulebook pp. 33-34:
  Range 0-1; ZBP-2). The rulebook is followed.
