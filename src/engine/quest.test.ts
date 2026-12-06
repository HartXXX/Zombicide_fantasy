import { describe, expect, it } from "vitest";
import { cardDef, questDef } from "../rules/data";
import type { Shared } from "../rules/state";
import { board } from "./core";
import { blank, count, dice, equip, noDice, only, put, refusal, send, sv } from "./testing";

// Q0 zones:  0b 0b 1s | 2b 3s 4b  /  5s 6s 7s | 8s 9s 10s  /  11b 12s 13b | 14b 15s 16b   (17: yellow Vault)
// Card 37 (an Extra Activation for Walkers) spawns nothing, at any level, when no Walker is on the board.
const QUIET = Array.from({ length: 20 }, () => 37);

/** One Action (or the end of the Turn); after the Zombies' Phase the board is cleared of Zombies again. */
function step(s: Shared, type: string, args: Record<string, unknown>, random = noDice): Shared {
  s.zombieDeck = QUIET.slice();
  const out = send(s, type, args, random);
  if (type === "end") out.zombies = [];
  return out;
}

describe("Q0 Danse Macabre (p. 38): played to the end", () => {
  it("blue Objective, blue door, green Objective, green door, out through the Exit: won", () => {
    let s = blank({ survivors: ["clovis"] });
    for (const o of s.objectives) o.color = o.zone === 11 ? "blue" : o.zone === 8 ? "green" : "red";
    const c = { survivor: "clovis" };
    const sword = sv(s, "clovis").hands.find((x) => x && cardDef(x).door)!;
    const turn = (...acts: [string, Record<string, unknown>, ((() => number) | undefined)?][]) => {
      for (const [type, args, random] of acts) s = step(s, type, { ...c, ...args }, random);
      s = step(s, "end", c);
    };
    turn(["move", { to: 11 }], ["take", {}], ["move", { to: 12 }]);
    expect(s.objectives.find((o) => o.zone === 11)!.taken).toBe(true);
    turn(["move", { to: 6 }], ["open", { door: 5, weapon: sword }, dice(6)], ["move", { to: 0 }]);
    turn(["open", { door: 2, weapon: sword }, dice(6)], ["move", { to: 1 }], ["move", { to: 7 }]);
    turn(["move", { to: 8 }], ["take", {}], ["move", { to: 9 }]);
    // 10 experience: Yellow, +1 Action.
    expect(sv(s, "clovis").skills).toContain("plus1-action");
    turn(["move", { to: 10 }], ["take", {}], ["move", { to: 9 }], ["move", { to: 3 }]);
    s = step(s, "open", { ...c, door: 3, weapon: sword }, dice(6));
    s = step(s, "move", { ...c, to: 4 });
    expect(s.result).toBeFalsy();
    s = step(s, "end", { ...c, escape: true });
    expect(s.result?.won).toBe(true);
    expect(s.phase).toBe("over");
  });
  it("the Exit takes a Survivor only with no Zombie in it", () => {
    const s = blank({ survivors: ["clovis"] });
    sv(s, "clovis").zone = 4;
    put(s, 4, "walker");
    expect(refusal(s, "end", { survivor: "clovis", escape: true })).toMatch(/Zombie/);
  });
  it("a Survivor dies: a quest that needs all of them out is lost (ZBP-6)", () => {
    let s = blank({ survivors: ["clovis", "baldric"] });
    sv(s, "baldric").zone = 11;
    sv(s, "baldric").wounds = 2;
    put(s, 11, "walker");
    s.zombieDeck = QUIET.slice();
    s = send(s, "end", { survivor: "clovis" });
    s = send(s, "end", { survivor: "baldric" });
    expect(sv(s, "baldric").state).toBe("dead");
    expect(s.result?.won).toBe(false);
    expect(s.result?.why).toMatch(/ZBP-6/);
  });
});

describe("Q1 Big Game Hunting (p. 40)", () => {
  it("the blue Objective brings a Necromancer; with one on the board, an Abomination", () => {
    let s = blank({ quest: "q1" });
    only(s, "clovis");
    const blue = s.objectives.find((o) => o.color === "blue")!;
    sv(s, "clovis").zone = blue.zone;
    s = send(s, "take", { survivor: "clovis" });
    expect(count(s, blue.zone, "necromancer")).toBe(1);
    expect(s.spawns.some((t) => t.color === "necromancer" && t.zone === blue.zone)).toBe(true);
    const t = blank({ quest: "q1" });
    only(t, "clovis");
    t.necromancer = { entry: t.spawns[0].zone };
    put(t, t.spawns[0].zone, "necromancer");
    sv(t, "clovis").zone = blue.zone;
    t.objectives.forEach((o) => (o.color = o.zone === blue.zone ? "blue" : "red"));
    const u = send(t, "take", { survivor: "clovis" });
    expect(count(u, blue.zone, "abomination")).toBe(1);
  });
  it("won with an Abomination and a Necromancer killed and every Objective taken", () => {
    let s = blank({ quest: "q1" });
    only(s, "clovis");
    s.kills.abomination = 1;
    s.kills.necromancer = 1;
    const last = s.objectives.find((o) => o.color === "red")!;
    s.objectives.forEach((o) => (o.taken = o !== last));
    sv(s, "clovis").zone = last.zone;
    s = send(s, "take", { survivor: "clovis" });
    expect(s.result?.won).toBe(true);
  });
});

describe("Q4 Famine (p. 43)", () => {
  it("first the food, then all six starting Survivors in the yellow Vault at an End Phase; its door waits for the blue Objective", () => {
    let s = blank({ quest: "q4" });
    const b = board(s);
    const vault = b.zones.findIndex((z) => z.vault === "yellow");
    const vdoor = b.doors.findIndex((d) => d.vault === "yellow");
    const outside = b.doors[vdoor].zones.find((z) => z !== vault)!;
    const food: string[] = [];
    for (const id of ["apples", "salted-meat", "water"]) food.push(...[1, 2].map((i) => `${id}#${i}`));
    for (const f of food) expect(cardDef(f).kind).toBe("food");
    equip(s, "ann", [null], null, food.slice(0, 3));
    equip(s, "nelly", [null], null, food.slice(3));
    s.survivors.forEach((x) => (x.zone = outside));
    expect(refusal(s, "open", { survivor: "clovis", door: vdoor, weapon: "short-sword-start#2" })).toMatch(/blue Objective/);
    s.objectives.find((o) => o.color === "blue")!.taken = true;
    s = send(s, "open", { survivor: "clovis", door: vdoor, weapon: "short-sword-start#2" }, dice(6));
    // The food was in hand from the start: the first stage is reached by the first command.
    expect(s.stage).toBe(1);
    s.zombies = []; // the Survivors were set down outside by hand: their building never spawned when entered
    s.survivors.forEach((x) => (x.zone = vault));
    s.zombieDeck = QUIET.slice();
    const order = [sv(s, "clovis"), ...s.survivors.filter((x) => x.id !== "clovis")].map((x) => x.id);
    for (const id of order) s = send(s, "end", { survivor: id }, noDice, sv(s, id).seat);
    expect(s.result?.won).toBe(true);
  });
});

describe("Q9 The Hellhole (p. 48)", () => {
  it("first every Spawn Zone in the Hellhole, then Dragon Fire in it", () => {
    let s = blank({ quest: "q9" });
    only(s, "ann");
    const zone = questDef("q9").map.named.hellhole;
    expect(board(s).zones[zone].kind).toBe("building");
    s.spawns.forEach((t) => (t.zone = zone));
    sv(s, "ann").zone = zone;
    equip(s, "ann", ["dragon-bile#1", "torch#1"]);
    s = send(s, "noise", { survivor: "ann" });
    expect(s.stage).toBe(1);
    s = send(s, "bile", { survivor: "ann", card: "dragon-bile#1", zone });
    s = send(s, "ignite", { survivor: "ann", card: "torch#1", zone });
    // Ann burns with the Hellhole, but the quest is won by the fire itself.
    expect(s.result?.won).toBe(true);
  });
});

describe("Q10 Trial by Fire (p. 49)", () => {
  it("the violet Vault holds the four Dragon Biles and opens once every Objective is taken", () => {
    const s = blank({ quest: "q10" });
    expect(s.vaults.violet.map((c) => cardDef(c).id)).toEqual(["dragon-bile", "dragon-bile", "dragon-bile", "dragon-bile"]);
    expect(s.equipment.some((c) => cardDef(c).id === "dragon-bile")).toBe(false);
    const b = board(s);
    const vdoor = b.doors.findIndex((d) => d.vault === "violet");
    sv(s, "clovis").zone = b.doors[vdoor].zones.find((z) => b.zones[z].kind !== "vault")!;
    s.objectives.forEach((o, i) => (o.taken = i > 0));
    expect(refusal(s, "open", { survivor: "clovis", door: vdoor, weapon: "short-sword-start#2" })).toMatch(/Objective/);
    s.objectives[0].taken = true;
    const t = send(s, "open", { survivor: "clovis", door: vdoor, weapon: "short-sword-start#2" }, dice(6));
    expect(t.doors[vdoor]).toBe(true);
  });
  it("won when the Abomination dies", () => {
    let s = blank({ quest: "q10" });
    only(s, "samson");
    const z = sv(s, "samson").zone;
    put(s, z, "abomination");
    equip(s, "samson", ["hammer-start#1"]);
    sv(s, "samson").skills = ["plus1-damage-melee"];
    s = send(s, "attack", { survivor: "samson", mode: "melee", weapons: ["hammer-start#1"] }, dice(6));
    expect(s.result?.won).toBe(true);
  });
});
