import { describe, expect, it } from "vitest";
import { boardFor } from "../rules/map";
import { blank, count, dice, equip, only, put, refusal, send, sv } from "./testing";

// Q0 zones:  0b 0b 1s | 2b 3s 4b  /  5s 6s 7s | 8s 9s 10s  /  11b 12s 13b | 14b 15s 16b   (17: yellow Vault)
// The Survivors start in street 12; door 11-12 is open from the start.

describe("Move (p. 19)", () => {
  it("one Action, plus one per Zombie in the Zone left", () => {
    let s = blank();
    put(s, 12, "walker", 2);
    s = send(s, "move", { survivor: "clovis", to: 6 });
    expect(sv(s, "clovis").zone).toBe(6);
    expect(sv(s, "clovis").actions).toBe(3);
  });
  it("not without the Actions, not through walls or closed doors", () => {
    const s = blank();
    put(s, 12, "walker", 3);
    expect(refusal(s, "move", { survivor: "clovis", to: 6 })).toMatch(/no Action left/);
    expect(refusal(blank(), "move", { survivor: "clovis", to: 13 })).toMatch(/p\. 11/);
  });
  it("Slippery: no extra Actions to leave Zombies (p. 54)", () => {
    let s = blank();
    sv(s, "nelly").skills.push("slippery");
    put(s, 12, "walker", 3);
    s = send(s, "move", { survivor: "nelly", to: 6 });
    // Nelly's Blue Skill is +1 free Move Action: the Move costs nothing.
    expect(sv(s, "nelly").actions).toBe(0);
  });
  it("+1 free Move Action is spent first (p. 52)", () => {
    let s = blank();
    s = send(s, "move", { survivor: "nelly", to: 6 });
    expect(sv(s, "nelly").actions).toBe(0);
    s = send(s, "move", { survivor: "nelly", to: 5 });
    expect(sv(s, "nelly").actions).toBe(1);
  });
  it("one Survivor at a time: the active one ends his Turn before another acts", () => {
    const s = send(blank(), "move", { survivor: "clovis", to: 6 });
    expect(refusal(s, "move", { survivor: "ann", to: 6 })).toMatch(/end it first/);
  });
});

describe("Search (p. 19)", () => {
  it("only in a building Zone without Zombies, once per Turn; the card waits to be placed", () => {
    let s = blank();
    expect(refusal(s, "search", { survivor: "clovis" })).toMatch(/building/);
    s = send(s, "move", { survivor: "clovis", to: 11 });
    s.equipment = ["sword#1", "axe#1"];
    s = send(s, "search", { survivor: "clovis" });
    expect(sv(s, "clovis").found).toEqual(["sword#1"]);
    expect(refusal(s, "move", { survivor: "clovis", to: 12 })).toMatch(/Place or discard/);
    s = send(s, "arrange", { survivor: "clovis", layout: { hands: ["sword#1", "short-sword-start#2"], body: null, backpack: [] } });
    expect(sv(s, "clovis").hands[0]).toBe("sword#1");
    expect(sv(s, "clovis").actions).toBe(2); // the move and the Search; placing the card was free
    expect(refusal(s, "search", { survivor: "clovis" })).toMatch(/once per Turn/);
  });
  it("Aaahh!!: a Walker in the Zone searched", () => {
    let s = send(blank(), "move", { survivor: "clovis", to: 11 });
    s.equipment = ["aaahh#1"];
    s = send(s, "search", { survivor: "clovis" });
    expect(count(s, 11, "walker")).toBe(1);
    expect(s.equipmentDiscard).toContain("aaahh#1");
  });
  it("Vaults cannot be Searched (p. 36)", () => {
    const s = blank();
    sv(s, "clovis").zone = 17;
    expect(refusal(s, "search", { survivor: "clovis" })).toMatch(/Vaults cannot/);
  });
});

describe("Inventory (p. 17)", () => {
  it("Hand cards in Hands, armour or the listed card on the Body, five in the Backpack", () => {
    const s = blank();
    equip(s, "clovis", ["sword#1"], null, ["plate-armor#1", "shield#1"]);
    expect(refusal(s, "arrange", { survivor: "clovis", layout: { hands: ["plate-armor#1", "sword#1"], body: null, backpack: ["shield#1"] } })).toMatch(/Hand symbol/);
    // Clovis's Body slot may hold a Shield (his ID card), Ann's may not.
    send(s, "arrange", { survivor: "clovis", layout: { hands: ["sword#1", null], body: "shield#1", backpack: ["plate-armor#1"] } });
    equip(s, "ann", ["sword#2"], null, ["shield#2"]);
    expect(refusal(s, "arrange", { survivor: "ann", layout: { hands: ["sword#2", null], body: "shield#2", backpack: [] } })).toMatch(/Body slot/);
  });
  it("Trade with one Survivor in the same Zone for one Action (p. 20)", () => {
    let s = blank();
    equip(s, "clovis", ["sword#1"], null, []);
    equip(s, "ann", ["axe#1"], null, []);
    s = send(s, "trade", { survivor: "clovis", other: "ann", layout: { hands: ["sword#1", "axe#1"], body: null, backpack: [] }, otherLayout: { hands: [null, null], body: null, backpack: [] } });
    expect(sv(s, "clovis").hands).toEqual(["sword#1", "axe#1"]);
    expect(sv(s, "ann").hands).toEqual([null, null]);
    expect(sv(s, "clovis").actions).toBe(1);
  });
});

describe("Doors (pp. 19-20)", () => {
  it("a weapon with the door symbol opens on a roll of its value; noisy; the building spawns", () => {
    let s = blank();
    sv(s, "clovis").zone = 6;
    s.zombieDeck = [4]; // Blue line: 1 Walker
    // Door 0-6 is the blue door: locked until the blue Objective is taken (Q0).
    expect(refusal(s, "open", { survivor: "clovis", door: 5, weapon: "short-sword-start#2" })).toMatch(/blue Objective/);
    sv(s, "clovis").zone = 12;
    s.objectives[0].color = "blue";
    s.objectives[0].taken = true;
    sv(s, "clovis").zone = 6;
    s = send(s, "open", { survivor: "clovis", door: 5, weapon: "short-sword-start#2" }, dice(3));
    expect(s.doors[5]).toBe(false); // 3 is under 4+
    s = send(s, "open", { survivor: "clovis", door: 5, weapon: "short-sword-start#2" }, dice(4));
    expect(s.doors[5]).toBe(true);
    expect(s.noise[6]).toBe(2);
    expect(count(s, 0, "walker")).toBe(1); // building 0 is one Zone: one Zombie card
  });
  it("buildings open at the start are never spawned in (p. 20)", () => {
    const s = blank();
    expect(s.revealed[boardFor("q0").building[11]]).toBe(true);
    expect(s.revealed[boardFor("q0").building[0]]).toBe(false);
  });
});


describe("Melee Action (p. 33)", () => {
  it("hits are divided freely; a Fatty needs Damage 2", () => {
    let s = blank();
    only(s, "clovis");
    equip(s, "clovis", ["sword#1"]);
    sv(s, "clovis").skills = [];
    put(s, 12, "walker");
    put(s, 12, "fatty");
    s = send(s, "attack", { survivor: "clovis", mode: "melee", weapons: ["sword#1"] }, dice(5, 6));
    expect(count(s, 12, "walker")).toBe(0);
    expect(count(s, 12, "fatty")).toBe(1);
    expect(sv(s, "clovis").xp).toBe(1);
  });
  it("Dual Daggers: each gives the other +1 die, 4 dice in all (p. 32)", () => {
    let s = blank();
    only(s, "samson");
    equip(s, "samson", ["dagger#1", "dagger#2"]);
    sv(s, "samson").skills = [];
    put(s, 12, "walker", 4);
    s = send(s, "attack", { survivor: "samson", mode: "melee", weapons: ["dagger#1", "dagger#2"] }, dice(4, 4, 4, 4));
    expect(count(s, 12)).toBe(0);
  });
  it("two different weapons cannot strike together", () => {
    const s = blank();
    equip(s, "samson", ["dagger#1", "sword#1"]);
    put(s, 12, "walker");
    expect(refusal(s, "attack", { survivor: "samson", mode: "melee", weapons: ["dagger#1", "sword#1"] })).toMatch(/identical Dual/);
  });
  it("+1 Damage: Melee lets Samson kill an Abomination with a Damage 2 weapon (p. 18)", () => {
    let s = blank();
    only(s, "samson");
    equip(s, "samson", ["hammer#1"]);
    sv(s, "samson").skills = ["plus1-damage-melee"];
    put(s, 12, "abomination");
    s = send(s, "attack", { survivor: "samson", mode: "melee", weapons: ["hammer#1"] }, dice(6));
    expect(s.kills.abomination).toBe(1);
    expect(sv(s, "samson").xp).toBe(5);
  });
});

describe("Ranged Action (pp. 33-35)", () => {
  it("Targeting Priority: Walkers first; 1-Damage hits are lost on a Fatty (p. 34)", () => {
    let s = blank();
    only(s, "silas");
    sv(s, "silas").skills = [];
    equip(s, "silas", ["repeating-crossbow#1", "repeating-crossbow#2"]);
    put(s, 6, "walker", 3);
    put(s, 6, "fatty");
    put(s, 6, "runner", 2);
    s = send(s, "attack", { survivor: "silas", mode: "ranged", weapons: ["repeating-crossbow#1", "repeating-crossbow#2"], zone: 6 }, dice(6, 6, 6, 6, 6, 1));
    expect(count(s, 6, "walker")).toBe(0);
    expect(count(s, 6, "fatty")).toBe(1);
    expect(count(s, 6, "runner")).toBe(2);
  });
  it("out of Range or out of sight is refused", () => {
    const s = blank();
    equip(s, "silas", ["longbow#1"]);
    put(s, 12, "walker");
    expect(refusal(s, "attack", { survivor: "silas", mode: "ranged", weapons: ["longbow#1"], zone: 12 })).toMatch(/Range 1-3/);
    expect(refusal(s, "attack", { survivor: "silas", mode: "ranged", weapons: ["longbow#1"], zone: 8 })).toMatch(/Line of Sight/);
  });
  it("Friendly Fire: misses hit the other Survivors in the target Zone, Damage each (p. 34)", () => {
    let s = blank();
    only(s, "baldric", "clovis");
    equip(s, "baldric", ["crossbow#1"]);
    equip(s, "clovis", [null]);
    sv(s, "baldric").skills = [];
    sv(s, "clovis").zone = 6;
    put(s, 6, "walker", 2);
    s = send(s, "attack", { survivor: "baldric", mode: "ranged", weapons: ["crossbow#1"], zone: 6 }, dice(5, 2));
    expect(count(s, 6, "walker")).toBe(1);
    expect(sv(s, "clovis").wounds).toBe(2);
  });
  it("Point-blank: at Range 0, free choice of targets and no Friendly Fire (p. 53)", () => {
    let s = blank();
    only(s, "silas", "clovis");
    equip(s, "silas", ["longbow#1"]);
    sv(s, "silas").skills = ["point-blank"];
    put(s, 12, "walker");
    put(s, 12, "runner");
    s = send(s, "attack", { survivor: "silas", mode: "ranged", weapons: ["longbow#1"], zone: 12, order: ["runner"] }, dice(4));
    expect(count(s, 12, "runner")).toBe(0);
    s = send(s, "attack", { survivor: "silas", mode: "ranged", weapons: ["longbow#1"], zone: 12 }, dice(1));
    expect(sv(s, "clovis").wounds).toBe(0);
  });
  it("a reloadable weapon fires once until reloaded; the End Phase reloads it (p. 35)", () => {
    let s = blank();
    only(s, "nelly");
    equip(s, "nelly", ["hand-crossbow#1", "hand-crossbow#2"]);
    sv(s, "nelly").skills = [];
    put(s, 6, "walker", 5);
    s = send(s, "attack", { survivor: "nelly", mode: "ranged", weapons: ["hand-crossbow#1", "hand-crossbow#2"], zone: 6 }, dice(1, 1, 1, 1));
    expect(refusal(s, "attack", { survivor: "nelly", mode: "ranged", weapons: ["hand-crossbow#1"], zone: 6 })).toMatch(/reloaded/);
    s = send(s, "reload", { survivor: "nelly" });
    expect(sv(s, "nelly").empty).toEqual([]);
  });
  it("Plenty Of Arrows: re-roll the dice of a Ranged Action with an Arrows weapon", () => {
    let s = blank();
    only(s, "silas");
    equip(s, "silas", ["short-bow#1"], null, ["plenty-of-arrows#1"]);
    sv(s, "silas").skills = [];
    put(s, 6, "walker");
    s = send(s, "attack", { survivor: "silas", mode: "ranged", weapons: ["short-bow#1"], zone: 6 }, dice(1));
    expect(s.pending?.kind).toBe("reroll");
    s = send(s, "reroll", { yes: true }, dice(5));
    expect(count(s, 6)).toBe(0);
  });
});

describe("Dragon Bile and Dragon Fire (p. 35)", () => {
  it("every Actor in the Zone dies, Abominations too; the thrower earns all the experience", () => {
    let s = blank();
    only(s, "ann");
    equip(s, "ann", ["dragon-bile#1", "torch#1"]);
    put(s, 6, "abomination");
    put(s, 6, "walker", 3);
    s = send(s, "bile", { survivor: "ann", card: "dragon-bile#1", zone: 6 });
    s = send(s, "ignite", { survivor: "ann", card: "torch#1", zone: 6 });
    expect(count(s, 6)).toBe(0);
    expect(sv(s, "ann").xp).toBe(8);
    expect(s.bile).toEqual([]);
  });
  it("Range 0-1 only", () => {
    const s = blank();
    sv(s, "ann").zone = 7;
    equip(s, "ann", ["dragon-bile#1"]);
    expect(refusal(s, "bile", { survivor: "ann", card: "dragon-bile#1", zone: 9 })).toMatch(/Range 0-1/);
  });
});

describe("Experience and Skills (p. 16)", () => {
  it("Yellow at 7: +1 Action, usable at once", () => {
    let s = blank();
    only(s, "clovis");
    sv(s, "clovis").xp = 6;
    equip(s, "clovis", ["sword#1"]);
    put(s, 12, "walker", 3);
    s = send(s, "attack", { survivor: "clovis", mode: "melee", weapons: ["sword#1"] }, dice(6, 6, 6)); // +1 die: Melee
    expect(sv(s, "clovis").skills).toContain("plus1-action");
    s = send(s, "move", { survivor: "clovis", to: 11 });
    s = send(s, "move", { survivor: "clovis", to: 12 });
    put(s, 12, "walker");
    s = send(s, "attack", { survivor: "clovis", mode: "melee", weapons: ["sword#1"] }, dice(6, 1, 1));
    expect(sv(s, "clovis").actions).toBe(4);
  });
  it("the Orange Skill is chosen by the Survivor's player", () => {
    let s = blank();
    only(s, "clovis");
    sv(s, "clovis").xp = 18;
    equip(s, "clovis", ["sword#1"]);
    put(s, 12, "walker");
    s = send(s, "attack", { survivor: "clovis", mode: "melee", weapons: ["sword#1"] }, dice(6, 1, 1));
    expect(s.pending?.kind).toBe("skill");
    expect(refusal(s, "move", { survivor: "clovis", to: 6 })).toMatch(/choose a Skill/);
    s = send(s, "skill", { skill: "swordmaster" });
    expect(sv(s, "clovis").skills).toContain("swordmaster");
  });
});

describe("Enchantments (p. 22)", () => {
  it("Healing: a Survivor in sight recovers a Wound; once per Turn per card; noisy", () => {
    let s = blank();
    equip(s, "baldric", ["healing#1"]);
    sv(s, "clovis").wounds = 2;
    s = send(s, "enchant", { survivor: "baldric", card: "healing#1", target: "clovis" });
    expect(sv(s, "clovis").wounds).toBe(1);
    expect(sv(s, "baldric").actions).toBe(0); // Spellcaster's free Action
    expect(s.noise[12]).toBe(1);
    expect(refusal(s, "enchant", { survivor: "baldric", card: "healing#1", target: "clovis" })).toMatch(/once per Turn/);
  });
});

describe("Objectives (p. 22)", () => {
  it("5 experience; the green Objective wakes the green Spawn Zone (Q0)", () => {
    let s = blank();
    const green = s.objectives.findIndex((o) => o.color === "green");
    sv(s, "clovis").zone = s.objectives[green].zone;
    s = send(s, "take", { survivor: "clovis" });
    expect(sv(s, "clovis").xp).toBe(5);
    expect(s.spawns.find((t) => t.color === "green")!.active).toBe(true);
  });
});
