/**
 * The board of a quest: Zones, how they connect, Line of Sight and Range (rulebook pp. 9-11, 33, 36).
 *
 * Zones come from the generator (src/data/quests.json): every street cell is a Zone, building rooms span one or more
 * cells (ZBP-3). Two Zones connect through an open edge (street to street, or an opening between rooms) or through a
 * door. Vaults are extra building Zones off the board, joined to every Vault door of their colour (p. 36).
 */
import { questDef, type Cell, type MapEdge, type QuestDef, type VaultColor } from "./data";

export type ZoneKind = "street" | "building" | "vault";
export interface Zone { kind: ZoneKind; tile: string; cells: Cell[]; vault?: VaultColor }
export interface Door {
  zones: [number, number];
  color: "neutral" | "blue" | "green" | VaultColor;
  /** A Vault door joins its Zone to the Vault of its colour. */
  vault?: VaultColor;
  open: boolean;
  /** Where a board door stands (for drawing): the edge east or south of cell (r, c). */
  at?: { r: number; c: number; dir: "E" | "S" };
}
export interface Link { a: number; b: number; door?: number }
export interface Board {
  rows: number;
  cols: number;
  grid: number[][];
  zones: Zone[];
  doors: Door[];
  links: Link[];
  /** Building number of each Zone (rooms joined by openings form one building, p. 20); -1 for streets and Vaults. */
  building: number[];
  buildings: number[][];
  edges: Map<string, MapEdge>;
}

const boards = new Map<string, Board>();

export function boardFor(quest: string): Board {
  let b = boards.get(quest);
  if (!b) {
    b = build(questDef(quest));
    boards.set(quest, b);
  }
  return b;
}

function key(a: Cell, b: Cell): string {
  return `${a[0]},${a[1]}|${b[0]},${b[1]}`;
}

function build(q: QuestDef): Board {
  const m = q.map;
  const zones: Zone[] = m.zones.map((z) => ({ kind: z.kind, tile: z.tile, cells: z.cells }));
  const doors: Door[] = m.doors.map((d) => ({ zones: d.zones, color: d.color, open: d.open, at: { r: d.r, c: d.c, dir: d.dir } }));
  const vaultZone: Partial<Record<VaultColor, number>> = {};
  for (const color of m.vaults) {
    vaultZone[color] = zones.length;
    zones.push({ kind: "vault", tile: "", cells: [], vault: color });
  }
  for (const v of m.vaultDoors) doors.push({ zones: [v.zone, vaultZone[v.color]!], color: v.color, vault: v.color, open: false });
  const links: Link[] = [];
  const seen = new Set<string>();
  const edges = new Map<string, MapEdge>();
  for (const e of m.edges) {
    edges.set(key(e.a, e.b), e);
    if (e.kind !== "open") continue;
    const a = m.grid[e.a[0]][e.a[1]];
    const b = m.grid[e.b[0]][e.b[1]];
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(k)) continue;
    seen.add(k);
    links.push({ a, b });
  }
  doors.forEach((d, i) => links.push({ a: d.zones[0], b: d.zones[1], door: i }));
  // Buildings: rooms joined by openings (not doors).
  const building = zones.map(() => -1);
  const buildings: number[][] = [];
  zones.forEach((z, i) => {
    if (z.kind !== "building" || building[i] >= 0) return;
    const id = buildings.length;
    const stack = [i];
    const rooms: number[] = [];
    building[i] = id;
    while (stack.length) {
      const x = stack.pop()!;
      rooms.push(x);
      for (const l of links) {
        if (l.door !== undefined) continue;
        const y = l.a === x ? l.b : l.b === x ? l.a : -1;
        if (y >= 0 && zones[y].kind === "building" && building[y] < 0) {
          building[y] = id;
          stack.push(y);
        }
      }
    }
    buildings.push(rooms.sort((a, b) => a - b));
  });
  return { rows: m.rows * 3, cols: m.cols * 3, grid: m.grid, zones, doors, links, building, buildings, edges };
}

/** The Zones joined to `zone`, with the door crossed (if any). */
export function neighbours(board: Board, zone: number): { zone: number; door?: number }[] {
  const out: { zone: number; door?: number }[] = [];
  for (const l of board.links) {
    if (l.a === zone) out.push({ zone: l.b, door: l.door });
    else if (l.b === zone) out.push({ zone: l.a, door: l.door });
  }
  return out;
}

/** Zones an Actor can step into now: open edges and open doors (p. 11). */
export function openNeighbours(board: Board, open: boolean[], zone: number): number[] {
  return neighbours(board, zone)
    .filter((n) => n.door === undefined || open[n.door])
    .map((n) => n.zone);
}

/** Breadth-first distances from `from`, crossing a door only when `cross(door)` says so. */
export function distances(board: Board, from: number, cross: (door: number) => boolean): number[] {
  const d = board.zones.map(() => Infinity);
  d[from] = 0;
  const queue = [from];
  while (queue.length) {
    const x = queue.shift()!;
    for (const n of neighbours(board, x)) {
      if (n.door !== undefined && !cross(n.door)) continue;
      if (d[n.zone] > d[x] + 1) {
        d[n.zone] = d[x] + 1;
        queue.push(n.zone);
      }
    }
  }
  return d;
}

const DIRS: Cell[] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/**
 * Line of Sight and Range from a Zone (p. 10): the Zones seen, each with the number of Zones the line crosses to
 * reach it. On the street, lines run straight along the board's edges through street Zones until a wall, a closed
 * door or the board's edge, and go at most one Zone into a building. Inside a building, an Actor sees the Zones
 * sharing an opening (or an open door) with his, one Zone away, and through an open door out along the street.
 * Nobody sees into or out of a Vault (p. 36).
 */
export function sight(board: Board, open: boolean[], from: number): Map<number, number> {
  const seen = new Map<number, number>([[from, 0]]);
  const origin = board.zones[from];
  if (origin.kind === "vault") return seen;
  for (const start of origin.cells) {
    for (const [dr, dc] of DIRS) {
      let cell: Cell = start;
      let zone = from;
      let range = 0;
      for (;;) {
        const next: Cell = [cell[0] + dr, cell[1] + dc];
        if (next[0] < 0 || next[1] < 0 || next[0] >= board.rows || next[1] >= board.cols) break;
        const nz = board.grid[next[0]][next[1]];
        if (nz !== zone) {
          const e = board.edges.get(dr + dc > 0 ? key(cell, next) : key(next, cell));
          if (!e || e.kind === "wall") break;
          if (e.kind === "door" && !open[e.door!]) break;
          range++;
          const was = seen.get(nz);
          if (was === undefined || was > range) seen.set(nz, range);
          const fromKind = board.zones[zone].kind;
          const toKind = board.zones[nz].kind;
          // Into a building: one Zone only. Out of a building into the street: on along the street.
          if (toKind === "building") break;
          if (fromKind === "building" && toKind === "street" && zone !== from) break;
          zone = nz;
        }
        cell = next;
      }
    }
  }
  return seen;
}

/** The centre of a Zone in cell units (for drawing and for the clockwise order of Spawn Zones). */
export function centre(board: Board, zone: number): [number, number] {
  const cells = board.zones[zone].cells;
  if (!cells.length) return [-1, -1];
  const r = cells.reduce((s, c) => s + c[0], 0) / cells.length + 0.5;
  const c = cells.reduce((s, x) => s + x[1], 0) / cells.length + 0.5;
  return [r, c];
}
