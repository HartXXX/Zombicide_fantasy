"""Extract what the game needs from the owner's Tabletop Simulator save of Zombicide: Black Plague.

    python3 -I vendor/extract_tts.py                 # write src/data/*.json and public/ pictures
    python3 -I vendor/extract_tts.py --check         # fail if the stored files differ from what the save gives
    python3 -I vendor/extract_tts.py --review DIR    # draw every quest map (tiles, zones, doors, tokens) into DIR

The save is not in the repository. Put it at vendor/tts/cache/zombicide-fantasy-tts.json (git-ignored) or point
ZBP_TTS_SAVE at it. Pictures the save links to are downloaded once into vendor/tts/cache/ (git-ignored).

What comes from the save:
  - the Equipment, Starting Equipment, Vault and Zombie (spawn) decks: which cards and how many of each;
  - the six core Survivors (names from the miniatures, the ID card pictures);
  - the tile pictures and, for each quest bag SET_M00..SET_M10, where its tiles, doors, vault doors, Spawn Zones,
    Objectives, Exit, starting area and Zombies lie (positions are in each bag's Lua script).
What comes from the hand tables beside this file (read by eye from the card and tile pictures, which the --review
pictures and tools/mapwork/FIELD-NOTES.md show):
  - equipment.json (card values and texts), spawn_cards.json (the four lines of every Zombie card),
    survivors.json (skill trees), tiles.json (the zones of each tile side), quests.json (titles, objectives and special
    rules, paraphrased).
"""

import hashlib
import io
import json
import math
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
CACHE = os.path.join(HERE, "tts", "cache")
SAVE = os.environ.get("ZBP_TTS_SAVE") or os.path.join(CACHE, "zombicide-fantasy-tts.json")
DATA = os.path.join(REPO, "src", "data")
PUBLIC = os.path.join(REPO, "public")

PROBLEMS = []  # what --review draws anyway and every other run refuses
TILE = 17.94  # a tile's width in TTS units (tiles sit 17.94 apart in the quest bags)


def load(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return json.load(f)


def save_data():
    with open(SAVE, encoding="utf-8") as f:
        return json.load(f)


def walk(o):
    yield o
    for c in o.get("ContainedObjects") or []:
        yield from walk(c)


def top(d, nick):
    for o in d["ObjectStates"]:
        if o.get("Nickname") == nick:
            return o
    raise SystemExit(f"no object '{nick}' in the save")


def fetch(url):
    """A picture the save links to, from the cache (downloaded once). Steam's old cloud host is served by akamai."""
    os.makedirs(CACHE, exist_ok=True)
    key = hashlib.sha1(url.encode()).hexdigest()[:16]
    path = os.path.join(CACHE, key + ".img")
    if not os.path.exists(path):
        ugc = url.split("/ugc/", 1)[1]
        with urllib.request.urlopen("https://steamusercontent-a.akamaihd.net/ugc/" + ugc, timeout=60) as r:
            body = r.read()
        with open(path, "wb") as f:
            f.write(body)
    return path


# ---------------------------------------------------------------------------------------------------------------
# Decks


def deck_cards(d, nick):
    bp = top(d, "Black Plague")
    for o in bp["ContainedObjects"]:
        if o.get("Name") == "Deck" and o.get("Nickname") == nick:
            return [(c["CardID"], c.get("Nickname") or "") for c in o["ContainedObjects"]]
    raise SystemExit(f"no deck '{nick}'")


def slug(name):
    return "".join(ch if ch.isalnum() else "-" for ch in name.lower()).strip("-").replace("--", "-")


def equipment(d):
    table = load("equipment.json")["cards"]
    counts = {}
    sources = {
        "Black Plague Equipment": "deck",
        "Black Plague Starting Equipment": "starting",
        "Black Plague - Vault": "vault",
    }
    vault_names = {304: "Inferno", 900: "Orcish Crossbow"}
    for nick, where in sources.items():
        for cid, name in deck_cards(d, nick):
            name = name or vault_names.get(cid, "")
            if not name:
                raise SystemExit(f"card {cid} in {nick} has no name")
            counts.setdefault((slug(name), where), 0)
            counts[(slug(name), where)] += 1
    out = []
    for (key, where), n in sorted(counts.items()):
        card_id = key if where != "starting" else key + "-start"
        if card_id not in table:
            raise SystemExit(f"equipment.json has no row for {card_id}")
        row = dict(table[card_id])
        row["id"] = card_id
        row["count"] = n
        row["deck"] = where
        out.append(row)
    missing = set(table) - {r["id"] for r in out}
    if missing:
        raise SystemExit(f"equipment.json rows not in the save: {sorted(missing)}")
    return out


def spawn_cards(d):
    table = load("spawn_cards.json")["cards"]
    cards = deck_cards(d, "Black Plague Spawn")
    out = []
    for cid, name in sorted(cards, key=lambda c: c[1]):
        num = int(name.split(" - ")[0])
        kind = name.split(" - ")[1]
        row = table[str(num)]
        expect = {"Zombies Invasion": "spawn", "Extra Activation": "extra", "Necromancer!": "necromancer", "Double Spawn!": "double"}[kind]
        if row["kind"] != expect:
            raise SystemExit(f"spawn card {num}: the save calls it {kind}, the table {row['kind']}")
        out.append({"n": num, **row})
    if len(out) != 54:
        raise SystemExit(f"{len(out)} Zombie cards, expected 54")
    return out


def survivors(d):
    table = load("survivors.json")["survivors"]
    bp = top(d, "Black Plague")
    names = []
    for o in bp["ContainedObjects"]:
        if o.get("Nickname") == "Black Plague - Chars":
            names = [c["Nickname"] for c in o["ContainedObjects"] if c["Name"] == "Figurine_Custom"]
    if sorted(names) != sorted(s["name"] for s in table):
        raise SystemExit(f"survivors in the save {names} differ from survivors.json")
    return table


# ---------------------------------------------------------------------------------------------------------------
# Tiles and quests

COLORS = {
    # door tint (ColorDiffuse) -> door colour
    "red": (0.856, 0.1, 0.094),
    "blue": (0.118, 0.53, 1.0),
    "green": (0.192, 0.701, 0.168),
}
OBJECTIVE_MESH = {
    "EA3905FFAA367831F411FB0396D96030F7E21579": "red",
    "DEBC36A21D22B9EABF416421AE38ED16C98C5FB7": "blue",
    "E5FD5F8EFEF7D394797055175D2A61AF5FB4C47F": "green",
}
SPAWN_MESH = {
    "CE15540A1D5107993A6A0CFD56817AA7B4C840D5": "red",
    "14CD3117AC5C50572BD45B41A216798A75C74D7F": "green",
}


def door_color(c):
    col = c.get("ColorDiffuse") or {}
    rgb = (col.get("r", 1), col.get("g", 1), col.get("b", 1))
    best = min(COLORS, key=lambda k: sum((a - b) ** 2 for a, b in zip(COLORS[k], rgb)))
    if sum((a - b) ** 2 for a, b in zip(COLORS[best], rgb)) > 0.05:
        return "open-white"
    return best


def tile_sides(d):
    """Side name -> picture URL, from the tiles in the quest bags (each carries one side on both faces)."""
    out = {}
    for o in walk(top(d, "Black Plague")):
        if o.get("Name") == "Custom_Tile" and len(o.get("Nickname", "")) == 2:
            pass
    for o in walk(top(d, "Black  Plague Missions")):
        n = o.get("Nickname", "")
        if o.get("Name") == "Custom_Tile" and len(n) == 2 and n[1] in "RV":
            out[n] = o["CustomImage"]["ImageURL"]
    # 2V is in no quest bag; it is the back of tile 2 in the Black Plague tile bag.
    for o in walk(top(d, "Black Plague")):
        if o.get("Name") == "Custom_Tile" and o.get("Nickname") == "2":
            out.setdefault("2V", o["CustomImage"]["ImageSecondaryURL"])
    return dict(sorted(out.items()))


def tiles():
    raw = load("tiles.json")
    out = {}
    for side, t in raw.items():
        if side.startswith("_"):
            continue
        rows = [r.split() for r in t["cells"]]
        assert len(rows) == 3 and all(len(r) == 3 for r in rows), side
        out[side] = {"cells": rows, "openings": t["openings"], "walls": t.get("walls", [])}
    return out


def mission_objects(bag):
    pos = {}
    for line in bag.get("LuaScript", "").splitlines():
        if line.startswith("--"):
            p = line[2:].split(",")
            pos[p[0]] = [float(x) for x in p[1:]]
    out = []
    for c in bag["ContainedObjects"]:
        p = pos.get(c["GUID"])
        if p is None:
            raise SystemExit(f"{bag['Nickname']}: no position for {c.get('Nickname')}")
        mesh = (c.get("CustomMesh") or {}).get("DiffuseURL", "").rstrip("/").split("/")[-1]
        out.append({"name": c["Name"], "nick": c.get("Nickname", ""), "x": p[0], "z": p[2], "rot": p[4] % 360, "flip": round(p[5]) % 360, "mesh": mesh, "obj": c})
    return out


def compose(bag, tiledefs):
    objs = mission_objects(bag)
    tl = [o for o in objs if o["name"] == "Custom_Tile" and len(o["nick"]) == 2]
    xmin = min(o["x"] for o in tl)
    zmax = max(o["z"] for o in tl)
    x0 = xmin - TILE / 2
    z0 = zmax + TILE / 2
    placed = []
    for o in tl:
        col = round((o["x"] - xmin) / TILE)
        row = round((zmax - o["z"]) / TILE)
        # Counter-clockwise quarter turns of the picture: the pictures stand upside down against their tile, and
        # TTS turns a tile clockwise as seen from above (checked against every rulebook quest map, FIELD-NOTES.md).
        turns = (2 - round(o["rot"] / 90)) % 4
        placed.append({"side": o["nick"], "row": row, "col": col, "turns": turns})
    rows = 1 + max(p["row"] for p in placed)
    cols = 1 + max(p["col"] for p in placed)
    cell = TILE / 3

    def at(o):
        return ((o["x"] - x0) / cell, (z0 - o["z"]) / cell)  # (gx, gy) in cells

    def inside(gx, gy):
        return 0 <= gx < cols * 3 and 0 <= gy < rows * 3

    things = {"doors": [], "vaultDoors": [], "spawns": [], "objectives": [], "exit": [], "start": [], "zombies": [], "vaults": [], "other": []}
    for o in objs:
        if o in tl:
            continue
        gx, gy = at(o)
        n = o["nick"]
        on = inside(gx, gy)
        if n.startswith("Door - "):
            # A door lies on the cell edge nearest to it.
            # Its turn says which way it stands: turned a quarter, it closes a wall between two columns of cells.
            fx = abs(gx - round(gx))
            fy = abs(gy - round(gy))
            if round(o["rot"] / 90) % 2 == 1:
                edge = {"r": math.floor(gy), "c": round(gx) - 1, "dir": "E"}  # between (r, c) and (r, c+1)
            else:
                edge = {"r": round(gy) - 1, "c": math.floor(gx), "dir": "S"}  # between (r, c) and (r+1, c)
            color = door_color(o["obj"])
            off = fx if edge["dir"] == "E" else fy
            if off > 0.4:
                PROBLEMS.append(f"a door {off:.2f} cells off its wall at {edge}")
            things["doors"].append({**edge, "color": "neutral" if color in ("red", "open-white") else color, "open": n == "Door - Open", "off": off})
        elif "Vault Door" in n:
            things["vaultDoors"].append({"r": math.floor(gy), "c": math.floor(gx), "color": "violet" if "Purple" in n else "yellow"})
        elif "Vault Room" in n:
            things["vaults"].append("violet" if "Purple" in n else "yellow")
        elif n.startswith("Zombie Spawn"):
            # Spawn tokens at the edge of the board stand half off it: they mark the edge Zone they touch.
            if -0.5 <= gx <= cols * 3 + 0.5 and -0.5 <= gy <= rows * 3 + 0.5:
                r = min(max(math.floor(gy), 0), rows * 3 - 1)
                c = min(max(math.floor(gx), 0), cols * 3 - 1)
                things["spawns"].append({"r": r, "c": c, "color": SPAWN_MESH.get(o["mesh"], "?"), "x": gx, "y": gy})
        elif n == "Objective token":
            if on:
                things["objectives"].append({"r": math.floor(gy), "c": math.floor(gx), "color": OBJECTIVE_MESH.get(o["mesh"], "?")})
        elif n == "Exit":
            things["exit"].append({"r": math.floor(gy), "c": math.floor(gx)})
        elif n == "Start Players HERE":
            things["start"].append({"r": math.floor(gy), "c": math.floor(gx)})
        elif n in ("Walker", "Runner", "Fatty", "Abomination"):
            things["zombies"].append({"r": math.floor(gy), "c": math.floor(gx), "type": n.lower()})
        else:
            things["other"].append({"nick": n, "on": on})
    return {"rows": rows, "cols": cols, "tiles": sorted(placed, key=lambda p: (p["row"], p["col"])), **things}


def turn_cell(r, c, turns):
    """Where cell (r, c) of a tile picture lands when TTS turns the tile `turns` quarter turns. TTS turns it
    counter-clockwise as seen from above (checked against the rulebook's quest maps, FIELD-NOTES.md)."""
    for _ in range(turns % 4):
        r, c = 2 - c, r
    return r, c


def zones(m, tdefs):
    """The quest's Zones: a grid of zone numbers, the zones (street or building) and every edge between two zones
    (open, wall or door)."""
    R, C = m["rows"] * 3, m["cols"] * 3
    key = [[None] * C for _ in range(R)]
    tile_of = [[None] * C for _ in range(R)]
    local = [[None] * C for _ in range(R)]
    for ti, t in enumerate(m["tiles"]):
        cells = tdefs[t["side"]]["cells"]
        for r in range(3):
            for c in range(3):
                rr, cc = turn_cell(r, c, t["turns"])
                gr, gc = t["row"] * 3 + rr, t["col"] * 3 + cc
                v = cells[r][c]
                key[gr][gc] = f"{ti}:s{r}{c}" if v == "s" else f"{ti}:{v}"
                tile_of[gr][gc] = ti
                local[gr][gc] = f"{r}{c}"
    order = []
    for r in range(R):
        for c in range(C):
            if key[r][c] is None:
                raise SystemExit("a cell without a tile")
            if key[r][c] not in order:
                order.append(key[r][c])
    zid = {k: i for i, k in enumerate(order)}
    grid = [[zid[key[r][c]] for c in range(C)] for r in range(R)]
    zl = []
    for k in order:
        cells = [[r, c] for r in range(R) for c in range(C) if key[r][c] == k]
        ti = int(k.split(":")[0])
        zl.append({"kind": "street" if ":s" in k else "building", "tile": m["tiles"][ti]["side"], "cells": cells})
    doors = {}
    for i, dd in enumerate(m["doors"]):
        a = (dd["r"], dd["c"])
        b = (dd["r"], dd["c"] + 1) if dd["dir"] == "E" else (dd["r"] + 1, dd["c"])
        doors[(a, b)] = i
    edges = []
    used = set()
    for r in range(R):
        for c in range(C):
            for b in ((r, c + 1), (r + 1, c)):
                if b[0] >= R or b[1] >= C:
                    continue
                a = (r, c)
                ka, kb = key[r][c], key[b[0]][b[1]]
                if ka == kb:
                    if (a, b) in doors:
                        PROBLEMS.append(f"{[t['side'] for t in m['tiles']]}: a door inside a zone at {a}-{b}")
                    continue
                street = zl[zid[ka]]["kind"] == "street" and zl[zid[kb]]["kind"] == "street"
                opening = False
                if tile_of[r][c] != tile_of[b[0]][b[1]]:
                    # Across a tile's edge, the half-walls of every corner room break into a doorway beside the
                    # tile's corner, and corner cells always meet corner cells (FIELD-NOTES.md, ZBP-11).
                    corner = all(x in "02" for x in local[r][c] + local[b[0]][b[1]])
                    opening = corner and not street
                else:
                    pair = sorted([local[r][c], local[b[0]][b[1]]])
                    side = m["tiles"][tile_of[r][c]]["side"]
                    opening = any(sorted(o) == pair for o in tdefs[side]["openings"])
                    if any(sorted(w) == pair for w in tdefs[side]["walls"]):
                        street = False  # a wall between two street cells (a railing), FIELD-NOTES.md
                if (a, b) in doors:
                    # A door token may close a gap in a wall (a doorway); it never stands in the street.
                    if street:
                        PROBLEMS.append(f"{[t['side'] for t in m['tiles']]}: a door in the street at {a}-{b}")
                    edges.append({"a": list(a), "b": list(b), "kind": "door", "door": doors[(a, b)]})
                    used.add((a, b))
                elif street or opening:
                    edges.append({"a": list(a), "b": list(b), "kind": "open"})
                else:
                    edges.append({"a": list(a), "b": list(b), "kind": "wall"})
    missing = [k for k in doors if k not in used]
    if missing:
        PROBLEMS.append(f"{[t['side'] for t in m['tiles']]}: doors off any wall: {missing}")
    return {"grid": grid, "zones": zl, "edges": edges}


def place(q, m):
    """Give every token the Zone it stands in, and check what the quest's hand table names on the map."""
    grid = m["grid"]
    for key in ("spawns", "objectives", "exit", "start", "zombies", "vaultDoors"):
        for t in m[key]:
            t["zone"] = grid[t["r"]][t["c"]]
    for t in m["objectives"]:
        t.pop("color", None)  # every quest places its coloured Objectives at random, face down
        t["tile"] = m["zones"][t["zone"]]["tile"]
    for t in m["spawns"]:
        if t["color"] == "red" or q.get("inactiveSpawns", {}).get(t["color"]):
            continue
        raise SystemExit(f"{q['id']}: a {t['color']} Spawn Zone the quest does not explain")
    # Vault doors may stand in the street too (Q7 puts both violet ones there, as the rulebook map does).
    for d in m["doors"]:
        a = [d["r"], d["c"]]
        b = [d["r"], d["c"] + 1] if d["dir"] == "E" else [d["r"] + 1, d["c"]]
        d["zones"] = [grid[a[0]][a[1]], grid[b[0]][b[1]]]
        if d["color"] != "neutral" and f"door:{d['color']}" not in q.get("locks", {}):
            raise SystemExit(f"{q['id']}: a {d['color']} door the quest does not explain")
    named = {}
    for name, want in q.get("named", {}).items():
        hits = [i for i, z in enumerate(m["zones"]) if z["tile"] == want["tile"] and z["kind"] == want["kind"]]
        if len(hits) != 1:
            raise SystemExit(f"{q['id']}: {name} names {len(hits)} zones")
        named[name] = hits[0]
    m["named"] = named
    for stage in q["win"]:
        for c in stage:
            if c["kind"] == "objectiveOnTile":
                hits = [o for o in m["objectives"] if o["tile"] == c["tile"]]
                if len(hits) != 1:
                    raise SystemExit(f"{q['id']}: {len(hits)} Objectives on tile {c['tile']}")
    # Every Zone must be reachable from the start with all doors open, save those the quest walls off on purpose.
    links = {}
    for e in m["edges"]:
        if e["kind"] == "wall":
            continue
        a, b = grid[e["a"][0]][e["a"][1]], grid[e["b"][0]][e["b"][1]]
        links.setdefault(a, set()).add(b)
        links.setdefault(b, set()).add(a)
    by_color = {}
    for v in m["vaultDoors"]:
        by_color.setdefault(v["color"], []).append(v["zone"])
    for zs in by_color.values():
        for a in zs:
            for b in zs:
                if a != b:
                    links.setdefault(a, set()).add(b)
    seen = {m["start"][0]["zone"]}
    todo = list(seen)
    while todo:
        x = todo.pop()
        for y in links.get(x, ()):
            if y not in seen:
                seen.add(y)
                todo.append(y)
    cut = [i for i in range(len(m["zones"])) if i not in seen]
    if sorted(cut) != sorted(q.get("unreachable", [])):
        PROBLEMS.append(f"{q['id']}: Zones cut off from the start: {cut}")
    colors = sorted({v["color"] for v in m["vaultDoors"]})
    if sorted(q.get("vaults", {})) != colors:
        raise SystemExit(f"{q['id']}: Vault doors {colors} against the table's Vaults {sorted(q.get('vaults', {}))}")


def quests(d):
    tiledefs = tiles()
    table = load("quests.json")["quests"]
    missions = top(d, "Black  Plague Missions")
    bags = {b["Nickname"]: b for b in missions["ContainedObjects"]}
    out = []
    for q in table:
        bag = bags[q["bag"]]
        m = compose(bag, tiledefs)
        for o in m["other"]:
            if o["on"] and o["nick"] not in q.get("ignore", []):
                raise SystemExit(f"{q['bag']}: unexpected object on the map: {o['nick']}")
        del m["other"]
        for door in m["doors"]:
            del door["off"]
        m.update(zones(m, tiledefs))
        for s in m["spawns"]:
            del s["x"], s["y"]
        place(q, m)
        q = {k: v for k, v in q.items() if k != "unreachable"}
        out.append({**{k: v for k, v in q.items() if k not in ("bag", "ignore")}, "map": m})
    return out


# ---------------------------------------------------------------------------------------------------------------
# Pictures for the screen (public/): the tile sides and the six Survivors, small enough for the members site.


def pictures(d):
    from PIL import Image

    files = {}
    for side, url in tile_sides(d).items():
        im = Image.open(fetch(url)).convert("RGB").resize((450, 450), Image.LANCZOS)
        b = io.BytesIO()
        im.save(b, "JPEG", quality=82)
        files[f"tiles/{side}.jpg"] = b.getvalue()
    return files


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def outputs(d):
    return {
        "equipment.json": equipment(d),
        "spawn.json": spawn_cards(d),
        "survivors.json": survivors(d),
        "tiles.json": tiles(),
        "quests.json": quests(d),
    }


def dump(v):
    return json.dumps(v, indent=1, ensure_ascii=False) + "\n"


def review(d, out_dir):
    """Every quest map drawn from the tile pictures with the zones, doors and tokens the generator found."""
    from PIL import Image, ImageDraw

    os.makedirs(out_dir, exist_ok=True)
    sides = tile_sides(d)
    S = 300
    cs = S // 3
    tdefs = tiles()
    for q in quests(d):
        m = q["map"]
        im = Image.new("RGB", (m["cols"] * S, m["rows"] * S), "white")
        for t in m["tiles"]:
            pic = Image.open(fetch(sides[t["side"]])).convert("RGB").resize((S, S))
            pic = pic.rotate(90 * t["turns"])  # TTS turns the tile counter-clockwise as seen from above
            im.paste(pic, (t["col"] * S, t["row"] * S))
        dr = ImageDraw.Draw(im)
        for e in m["edges"]:
            (ra, ca), (rb, cb) = e["a"], e["b"]
            if e["kind"] == "door":
                continue
            if rb == ra:
                x = cb * cs
                line = [x, ra * cs, x, ra * cs + cs]
            else:
                y = rb * cs
                line = [ca * cs, y, ca * cs + cs, y]
            if e["kind"] == "wall":
                dr.line(line, fill=(0, 0, 0), width=7)
            else:
                dr.line(line, fill=(0, 255, 255), width=1)
        for i, z in enumerate(m["zones"]):
            r, c = z["cells"][0]
            dr.text((c * cs + 4, r * cs + cs - 14), f"z{i}", fill=(0, 255, 255) if z["kind"] == "street" else (255, 160, 0))
        for t in m["tiles"]:
            dr.text((t["col"] * S + 6, t["row"] * S + 6), f"{t['side']} x{t['turns']}", fill=(255, 0, 255))
        col = {"neutral": (220, 30, 30), "blue": (30, 120, 255), "green": (30, 200, 30), "violet": (170, 60, 220), "yellow": (240, 210, 0), "red": (220, 30, 30)}
        for dd in m["doors"]:
            if dd["dir"] == "E":
                x = (dd["c"] + 1) * cs
                y = dd["r"] * cs
                dr.rectangle([x - 5, y + 20, x + 5, y + cs - 20], fill=col[dd["color"]], outline=(255, 255, 255) if dd["open"] else (0, 0, 0), width=3)
            else:
                x = dd["c"] * cs
                y = (dd["r"] + 1) * cs
                dr.rectangle([x + 20, y - 5, x + cs - 20, y + 5], fill=col[dd["color"]], outline=(255, 255, 255) if dd["open"] else (0, 0, 0), width=3)
        for v in m["vaultDoors"]:
            x, y = v["c"] * cs + cs // 2, v["r"] * cs + cs // 2
            dr.rectangle([x - 12, y - 12, x + 12, y + 12], outline=col[v["color"]], width=4)
        for s in m["spawns"]:
            x, y = s["c"] * cs + 15, s["r"] * cs + cs - 25
            dr.rectangle([x, y, x + 50, y + 16], fill=col.get(s["color"], (0, 0, 0)))
            dr.text((x + 4, y + 2), "SPAWN", fill=(0, 0, 0))
        for o in m["objectives"]:
            x, y = o["c"] * cs + cs - 30, o["r"] * cs + 10
            dr.line([x, y, x + 20, y + 20], fill=col["red"], width=5)
            dr.line([x + 20, y, x, y + 20], fill=col["red"], width=5)
        for e in m["exit"]:
            dr.text((e["c"] * cs + 30, e["r"] * cs + 45), "EXIT", fill=(255, 220, 0))
        for e in m["start"]:
            dr.ellipse([e["c"] * cs + 35, e["r"] * cs + 35, e["c"] * cs + 65, e["r"] * cs + 65], fill=(40, 160, 255))
        for z in m["zombies"]:
            dr.text((z["c"] * cs + 10, z["r"] * cs + 50), z["type"].upper(), fill=(255, 255, 255))
        im.save(os.path.join(out_dir, f"{q['id']}.png"))
        print("wrote", os.path.join(out_dir, f"{q['id']}.png"))


def main():
    d = save_data()
    if "--review" in sys.argv:
        review(d, sys.argv[sys.argv.index("--review") + 1])
        print("\n".join(PROBLEMS))
        return
    outs = outputs(d)
    if PROBLEMS:
        raise SystemExit("\n".join(PROBLEMS))
    check = "--check" in sys.argv
    bad = []
    for name, value in outs.items():
        path = os.path.join(DATA, name)
        text = dump(value)
        if check:
            if not os.path.exists(path) or open(path, encoding="utf-8").read() != text:
                bad.append(path)
        else:
            write(path, text)
    pics = pictures(d)
    for name, body in pics.items():
        path = os.path.join(PUBLIC, name)
        if check:
            if not os.path.exists(path):
                bad.append(path)
        else:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "wb") as f:
                f.write(body)
    if check:
        if bad:
            raise SystemExit("differs from the save: " + ", ".join(os.path.relpath(p, REPO) for p in bad))
        print(f"{len(outs)} data files and {len(pics)} pictures match the save")
    else:
        print(f"wrote {len(outs)} data files and {len(pics)} pictures")


if __name__ == "__main__":
    main()
