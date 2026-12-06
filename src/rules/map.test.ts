import { describe, expect, it } from "vitest";
import { QUESTS } from "./data";
import { boardFor, distances, openNeighbours, sight } from "./map";

// Q0 (Danse Macabre, tiles 9R and 4V), zones by cell:
//  0b  0b  1s |  2b  3s  4b
//  5s  6s  7s |  8s  9s 10s
// 11b 12s 13b | 14b 15s 16b      (b building, s street; 17 is the yellow Vault)
// A railing stands between streets 6 and 7; room 2 opens onto street 1 and room 13 onto room 14 by the doorways
// beside the tiles' corners (ZBP-11).
const b = boardFor("q0");
const closed = b.doors.map((d) => d.open);
const door = (x: number, y: number) => b.doors.findIndex((d) => d.zones.includes(x) && d.zones.includes(y));

describe("Zones (p. 9)", () => {
  it("every street cell is a Zone, rooms span their cells (ZBP-3)", () => {
    expect(b.grid[0][0]).toBe(b.grid[0][1]);
    expect(b.zones[b.grid[0][2]].kind).toBe("street");
    expect(b.zones[b.grid[1][0]].kind).toBe("street");
    expect(b.grid[1][0]).not.toBe(b.grid[1][1]);
  });
  it("a Vault is an extra building Zone joined to each Vault door of its colour (p. 36)", () => {
    const v = b.zones.findIndex((z) => z.kind === "vault");
    expect(b.zones[v].vault).toBe("yellow");
    expect(b.doors.filter((d) => d.vault === "yellow").map((d) => d.zones)).toEqual([[14, v], [16, v]]);
  });
  it("rooms joined by openings form one building; doors do not join them (p. 20)", () => {
    expect(b.building[0]).not.toBe(b.building[2]);
    expect(b.building[13]).toBe(b.building[14]);
    for (const q of QUESTS) {
      const bb = boardFor(q.id);
      for (const rooms of bb.buildings) for (const z of rooms) expect(bb.zones[z].kind).toBe("building");
    }
  });
});

describe("Movement (p. 11)", () => {
  it("streets join freely; buildings only through openings and open doors", () => {
    expect(openNeighbours(b, closed, 12).sort((x, y) => x - y)).toEqual([6, 11]);
    expect(openNeighbours(b, closed, 6).sort((x, y) => x - y)).toEqual([5, 12]);
    const open = closed.slice();
    open[door(0, 6)] = true;
    expect(openNeighbours(b, open, 6)).toContain(0);
  });
  it("no diagonal moves", () => {
    const d = distances(b, 12, () => false);
    expect(d[5]).toBe(2);
  });
  it("a railing between two street Zones is a wall; a doorway beside a tile's corner is an opening (ZBP-11)", () => {
    expect(openNeighbours(b, closed, 6)).not.toContain(7);
    expect(openNeighbours(b, closed, 1)).toContain(2);
    expect(openNeighbours(b, closed, 13)).toContain(14);
  });
});

describe("Line of Sight and Range (p. 10, p. 33)", () => {
  it("on the street, straight lines up to a wall or a closed door, one Zone into a building through an open door", () => {
    expect([...sight(b, closed, 12)].sort()).toEqual([[11, 1], [12, 0], [6, 1]].sort());
    expect([...sight(b, closed, 8)].sort()).toEqual([[8, 0], [7, 1], [9, 1], [10, 2]].sort());
  });
  it("from a building through an open door: out along the street", () => {
    expect([...sight(b, closed, 11)].sort()).toEqual([[11, 0], [12, 1]].sort());
  });
  it("inside a building: the Zones sharing an opening or an open door, one Zone away", () => {
    const seen = sight(b, closed, 13);
    expect(seen.get(14)).toBe(1);
    expect(seen.has(8)).toBe(false);
    const open = closed.slice();
    open[door(0, 6)] = true;
    expect(sight(b, open, 0).get(6)).toBe(1);
  });
  it("nobody sees into or out of a Vault (p. 36)", () => {
    const v = b.zones.findIndex((z) => z.kind === "vault");
    const open = b.doors.map(() => true);
    expect([...sight(b, open, v)]).toEqual([[v, 0]]);
    expect(sight(b, open, 14).has(v)).toBe(false);
  });
});
