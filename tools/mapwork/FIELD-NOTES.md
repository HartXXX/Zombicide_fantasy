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
- Tile edges. A tile draws half a wall along its border wherever a room touches it, and that half-wall always breaks
  into a doorway beside each corner of the tile (between about 0.09 and 0.2 of the tile's side from the corner), never
  in the middle cell: looked at on all 140 border segments of the 18 sides. As the tiles' grids line up, a corner cell
  always meets a corner cell, so two rooms on different tiles that meet at a corner cell share a doorway (Q2's central
  building is four rooms on four tiles joined this way, reached only through the Vaults), and a corner room facing
  another tile's street opens onto it. The quests close almost all of those street doorways with a door token (every
  one but the one between 4V's north-west room and 9R's street in Q0, where the rulebook's map has none either).
  Rooms on two tiles are two Zones (a Zone is a room, and the tiles' edges bound Zones; ZBP-11).
- Openings inside a tile, read again edge by edge on the pictures: 2R's rooms B and D, 1R's B and C (a stone slab lies
  in the doorway), 2V's A and B, 4R's A and B (a pipe runs through the doorway) and 9R's room B onto the street to its
  south (steps, like room C's).
- 9R: the area between rooms A and C, read as a room at first, is street (the D of the first table); a line of posts
  between its middle cell and the cell below is a railing: a wall between two street Zones (`walls`).
- A Zone no Survivor can reach from the start is refused unless the quest lists it in `unreachable`: 6R's walled
  central building in Q6 and Q10 (no door in the save or the rulebook's maps), and Q10's north-eastern building ("no
  door on purpose").
- 8R: the wall between rooms A and C stands a little below the cell line (about 0.46 of the tile's height); it is
  read on the cell line (ZBP-4).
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
