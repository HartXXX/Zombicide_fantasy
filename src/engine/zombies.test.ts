import { describe, expect, it } from "vitest";
import type { Shared } from "../rules/state";
import { at, blank, count, dice, equip, noDice, only, put, refusal, send, sv } from "./testing";

// Q0 zones:  0b 0b 1s | 2b 3s 4b  /  5s 6s 7s | 8s 9s 10s  /  11b 12s 13b | 14b 15s 16b   (17: yellow Vault)
// The Survivors start in street 12. A railing parts streets 6 and 7; the blue door (0-6) is locked until the blue
// Objective is taken. Spawn Zones: street 5 (red) and street 3 (green, inactive until the green Objective). Card 1
// spawns nothing at Blue.

function zombiesPhase(s: Shared, random = noDice, deck: number[] = [1]): Shared {
  s.zombieDeck = deck.slice();
  const who = s.survivors.filter((x) => x.state === "playing" && !x.done);
  let out = s;
  for (const x of who) out = send(out, "end", { survivor: x.id }, random);
  return out;
}

describe("Zombies attack (p. 23)", () => {
  it("each Zombie with a Survivor inflicts a Wound; Armor rolls negate some", () => {
    let s = blank();
    only(s, "clovis");
    equip(s, "clovis", ["sword#1"], "chainmail-armor#1");
    put(s, 12, "walker", 3);
    s = zombiesPhase(s, dice(4, 1, 1));
    expect(sv(s, "clovis").wounds).toBe(2);
    expect(s.round).toBe(2);
  });
  it("Survivors in the Zone share the Wounds as the players choose", () => {
    let s = blank();
    only(s, "clovis", "baldric");
    put(s, 12, "walker", 2);
    s = zombiesPhase(s);
    expect(s.pending?.kind).toBe("wounds");
    expect(refusal(s, "wounds", { alloc: { clovis: 1 } })).toMatch(/exactly 2/);
    s = send(s, "wounds", { alloc: { clovis: 2 } });
    expect(sv(s, "clovis").wounds).toBe(2);
    expect(sv(s, "baldric").wounds).toBe(0);
  });
  it("three Wounds eliminate a Survivor; the game is lost when none is left (p. 8)", () => {
    let s = blank();
    only(s, "baldric");
    put(s, 12, "walker", 3);
    s = zombiesPhase(s);
    expect(sv(s, "baldric").state).toBe("dead");
    expect(s.result?.won).toBe(false);
  });
  it("Abominations' Wounds ignore Armor", () => {
    let s = blank();
    only(s, "clovis");
    equip(s, "clovis", [null], "plate-armor#1");
    put(s, 12, "abomination");
    s = zombiesPhase(s);
    expect(sv(s, "clovis").wounds).toBe(1);
  });
  it("a Shield re-rolls the Armor worn, once (p. 23)", () => {
    let s = blank();
    only(s, "clovis");
    equip(s, "clovis", ["shield#1"], "plate-armor#1");
    put(s, 12, "walker", 2);
    s = zombiesPhase(s, dice(1, 1));
    expect(s.pending?.kind).toBe("armorReroll");
    s = send(s, "shield", { yes: true }, dice(3, 5));
    expect(sv(s, "clovis").wounds).toBe(0);
  });
});

describe("Zombies move (p. 24)", () => {
  it("toward the noisiest Zone with Survivors they see, one Zone", () => {
    let s = blank();
    only(s, "clovis", "ann");
    sv(s, "ann").zone = 11;
    sv(s, "clovis").zone = 6;
    s.noise[6] = 2;
    put(s, 12, "walker");
    s = zombiesPhase(s);
    // From 12 the Walker sees 6 (Clovis, noise 3) and 11 through the open door (Ann, noise 1).
    expect(count(s, 6, "walker")).toBe(1);
  });
  it("seeing nobody, toward the noisiest Zone, by the shortest path", () => {
    let s = blank();
    only(s, "clovis");
    sv(s, "clovis").zone = 11;
    put(s, 5, "walker");
    s = zombiesPhase(s);
    // 5 does not see into room 11 (a wall); the way there is 5, 6, 12, 11.
    expect(count(s, 6, "walker")).toBe(1);
  });
  it("Runners have two Actions: move, then attack (p. 25)", () => {
    let s = blank();
    only(s, "clovis");
    put(s, 6, "runner");
    s = zombiesPhase(s);
    expect(count(s, 12, "runner")).toBe(1);
    expect(sv(s, "clovis").wounds).toBe(1);
  });
  it("two routes of the same length: the group splits evenly, miniatures added; an Abomination keeps together (p. 24)", () => {
    // Q2: from street (1,1) to street (4,4) by the north and east streets or by the west and south ones, 6 Zones each.
    let s = blank({ quest: "q2" });
    only(s, "clovis");
    sv(s, "clovis").zone = at(s, 4, 4);
    put(s, at(s, 1, 1), "walker", 3);
    put(s, at(s, 1, 1), "abomination");
    s = zombiesPhase(s);
    expect(count(s, at(s, 1, 2), "walker")).toBe(2);
    expect(count(s, at(s, 2, 1), "walker")).toBe(2);
    expect(count(s, at(s, 1, 2), "abomination") + count(s, at(s, 2, 1), "abomination")).toBe(1);
  });
  it("a closed door stops them where no open path exists (ZBP-7)", () => {
    let s = blank();
    only(s, "clovis");
    sv(s, "clovis").zone = 13; // the room behind door 7-13
    put(s, 8, "walker");
    s = zombiesPhase(s);
    expect(count(s, 7, "walker")).toBe(1);
    s = zombiesPhase(s);
    expect(count(s, 7, "walker")).toBe(1);
    expect(count(s, 13)).toBe(0);
  });
  it("a locked door is no way at all (ZBP-7)", () => {
    let s = blank();
    only(s, "clovis");
    sv(s, "clovis").zone = 0; // behind the locked blue door and door 0-1
    put(s, 12, "walker");
    s = zombiesPhase(s);
    expect(count(s, 12, "walker")).toBe(1);
  });
});

describe("Spawning (pp. 25-28)", () => {
  it("the line of the most experienced Survivor's Danger Level", () => {
    let s = blank();
    only(s, "clovis");
    sv(s, "clovis").zone = 10;
    s = zombiesPhase(s, noDice, [4]); // card 4: Blue 1 Walker
    expect(count(s, 5, "walker")).toBe(1);
    s.survivors.forEach((x) => (x.xp = x.state === "playing" ? 7 : 0));
    s = zombiesPhase(s, noDice, [4]); // Yellow: 1 Runner
    expect(count(s, 5, "runner")).toBe(1);
  });
  it("Extra Activation cards do nothing at Blue; at Yellow all Zombies of the type activate (p. 26)", () => {
    let s = blank();
    only(s, "clovis");
    put(s, 5, "walker");
    s = zombiesPhase(s, noDice, [37]);
    expect(count(s, 6, "walker")).toBe(1);
    sv(s, "clovis").xp = 7;
    s = zombiesPhase(s, dice(), [37]);
    // Its own activation brings it into 11; the extra one: it attacks Clovis.
    expect(sv(s, "clovis").wounds).toBe(1);
  });
  it("Double Spawn: nothing here, two cards for the next Zone; on the last Zone, back to the first (p. 27)", () => {
    let s = blank();
    only(s, "clovis");
    sv(s, "clovis").zone = 9;
    s.spawns.forEach((t) => (t.active = true));
    // Clockwise from the top: street 3 (green) then street 5 (red).
    expect(s.spawns.map((t) => t.zone)).toEqual([3, 5]);
    s = zombiesPhase(s, noDice, [47, 4, 4]);
    expect(count(s, 3)).toBe(0);
    expect(count(s, 5, "walker")).toBe(2);
    s = zombiesPhase(s, noDice, [4, 47, 4, 4]);
    expect(count(s, 3, "walker")).toBe(3); // 1 + 2 for the extra double spawn on the first Zone
  });
  it("out of miniatures: those left are placed and all of the type activate (p. 28)", () => {
    let s = blank();
    only(s, "clovis");
    sv(s, "clovis").zone = 9;
    put(s, 0, "fatty", 13); // shut in room 0: they never cross its closed door
    s = zombiesPhase(s, dice(), [10, 10]); // card 10 Blue: 1 Fatty; then the box is empty
    expect(count(s, 5, "fatty") + count(s, 6, "fatty")).toBe(1);
  });
});

describe("Necromancers (pp. 29-30)", () => {
  it("one appears with his Spawn token and a spawn; he heads for the nearest other Spawn Zone and escapes", () => {
    let s = blank({ quest: "q1" });
    only(s, "clovis");
    s.zombieDeck = [];
    const first = s.spawns[0].zone;
    s = zombiesPhase(s, noDice, [41, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(count(s, first, "necromancer")).toBe(1);
    expect(s.spawns.some((t) => t.color === "necromancer" && t.zone === first)).toBe(true);
    let rounds = 0;
    while (s.necromancer && rounds++ < 20) s = zombiesPhase(s, noDice, [1, 1, 1, 1, 1, 1]);
    expect(s.necromancer).toBeNull();
    expect(s.spawns.filter((t) => t.color === "necromancer")).toEqual([]);
    expect(s.spawns.length).toBe(4);
  });
  it("killing him removes a Spawn Zone of the players' choice", () => {
    let s = blank({ quest: "q1" });
    only(s, "clovis");
    equip(s, "clovis", ["sword#1"]);
    sv(s, "clovis").skills = [];
    const z = sv(s, "clovis").zone;
    put(s, z, "necromancer");
    s.necromancer = { entry: s.spawns[0].zone };
    s.spawns[0].color = "necromancer";
    s = send(s, "attack", { survivor: "clovis", mode: "melee", weapons: ["sword#1"] }, dice(6, 1));
    expect(s.pending?.kind).toBe("removeSpawn");
    s = send(s, "removeSpawn", { spawn: 1 });
    expect(s.spawns.length).toBe(2);
    expect(s.spawns.every((t) => t.color === "red")).toBe(true);
  });
  it("with every Spawn token in one Zone, he still brings his own but flees as soon as he activates (p. 30)", () => {
    let s = blank({ quest: "q1" });
    only(s, "clovis");
    const z = s.spawns[0].zone;
    s.spawns.forEach((t) => (t.zone = z));
    const n = s.spawns.length;
    s = zombiesPhase(s, noDice, [41, 1, 1, 1, 1, 1, 1, 1]);
    expect(count(s, z, "necromancer")).toBe(1);
    expect(s.spawns.length).toBe(n + 1);
    s = zombiesPhase(s, noDice, [1, 1, 1, 1, 1, 1, 1, 1]);
    expect(s.necromancer).toBeNull();
    expect(count(s, z, "necromancer")).toBe(0);
    expect(s.spawns.every((t) => t.zone === z && t.color === "red")).toBe(true);
  });
  it("a second Necromancer card gives the one on the board an extra Activation", () => {
    let s = blank({ quest: "q1" });
    only(s, "clovis");
    put(s, s.spawns[0].zone, "necromancer");
    s.necromancer = { entry: s.spawns[0].zone };
    s.spawns.push({ zone: s.spawns[0].zone, color: "necromancer", active: true });
    s = zombiesPhase(s, noDice, [42, 1, 1, 1, 1, 1]);
    expect(s.log.some((l) => /extra Activation/.test(l))).toBe(true);
  });
});
