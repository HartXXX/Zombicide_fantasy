import { describe, expect, it } from "vitest";
import { board, freeActions } from "./core";
import { blank, count, dice, equip, noDice, only, put, refusal, send, sv } from "./testing";
import type { Shared } from "../rules/state";

// Q0 zones:  0b 0b 1s | 2b 3s 4b  /  5s 6s 7s | 8s 9s 10s  /  11b 12s 13b | 14b 15s 16b   (17: yellow Vault)
// The Survivors start in street 12 (joined to street 6 and, by an open door, to room 11); 5 lies beyond 6.
// Card 37 (an Extra Activation for Walkers) spawns nothing at the Blue Level.
const QUIET = Array.from({ length: 20 }, () => 37);

function skills(s: Shared, id: string, list: string[]): void {
  sv(s, id).skills = list;
  sv(s, id).free = freeActions(list);
}

describe("Skills (pp. 51-55)", () => {
  it("Barbarian: the Melee dice are the Zombies in the Zone instead of the weapon's (p. 52)", () => {
    let s = blank();
    only(s, "samson");
    skills(s, "samson", ["barbarian"]);
    equip(s, "samson", ["sword#1"]);
    put(s, 12, "walker", 4);
    s = send(s, "attack", { survivor: "samson", mode: "melee", weapons: ["sword#1"], substitute: true }, dice(4, 4, 4, 4));
    expect(count(s, 12)).toBe(0);
  });
  it("Iron rain: the same for a Ranged Action (p. 53)", () => {
    let s = blank();
    only(s, "silas");
    skills(s, "silas", ["iron-rain"]);
    equip(s, "silas", ["longbow#1"]);
    put(s, 6, "walker", 3);
    s = send(s, "attack", { survivor: "silas", mode: "ranged", weapons: ["longbow#1"], zone: 6, substitute: true }, dice(3, 3, 3));
    expect(count(s, 6)).toBe(0);
  });
  it("Swordmaster: two identical Melee weapons strike together even when they are not Dual (p. 54)", () => {
    const s = blank();
    only(s, "clovis");
    equip(s, "clovis", ["great-sword#1", "great-sword#2"]);
    put(s, 12, "walker", 2);
    skills(s, "clovis", []);
    const both = { survivor: "clovis", mode: "melee", weapons: ["great-sword#1", "great-sword#2"] };
    expect(refusal(s, "attack", both)).toMatch(/Dual/);
    skills(s, "clovis", ["swordmaster"]);
    const t = send(s, "attack", both, dice(5, 1, 1, 1, 1, 1, 1, 1, 1, 5));
    expect(count(t, 12)).toBe(0);
  });
  it("Spellbook: the spells in the Backpack count as equipped in Hand (p. 54)", () => {
    const s = blank();
    only(s, "baldric");
    equip(s, "baldric", [null], null, ["fireball#1"]);
    put(s, 6, "walker");
    const cast = { survivor: "baldric", mode: "magic", weapons: ["fireball#1"], zone: 6 };
    skills(s, "baldric", []);
    expect(refusal(s, "attack", cast)).toMatch(/in Hand/);
    skills(s, "baldric", ["spellbook"]);
    const t = send(s, "attack", cast, dice(4, 1, 1));
    expect(count(t, 6)).toBe(0);
  });
  it("Hit & run: after a kill, a free Move with no extra Actions for the Zombies left behind (p. 52)", () => {
    let s = blank();
    only(s, "nelly");
    skills(s, "nelly", ["hit-and-run"]);
    equip(s, "nelly", ["short-sword#1"]);
    put(s, 12, "walker", 3);
    s = send(s, "attack", { survivor: "nelly", mode: "melee", weapons: ["short-sword#1"] }, dice(4));
    expect(count(s, 12)).toBe(2);
    s = send(s, "move", { survivor: "nelly", to: 6 });
    expect(sv(s, "nelly").actions).toBe(1);
  });
  it("Bloodlust: Melee: up to two Zones into a Zone with Zombies, then a free Melee Action (p. 52)", () => {
    let s = blank();
    only(s, "ann");
    equip(s, "ann", ["sword#1"]);
    expect(refusal(s, "bloodlust", { survivor: "ann", path: [6, 5] })).toMatch(/at least one Zombie/);
    put(s, 5, "walker");
    s = send(s, "bloodlust", { survivor: "ann", path: [6, 5] });
    expect(sv(s, "ann").zone).toBe(5);
    s = send(s, "attack", { survivor: "ann", mode: "melee", weapons: ["sword#1"] }, dice(4, 1));
    expect(count(s, 5)).toBe(0);
    expect(sv(s, "ann").actions).toBe(1);
  });
  it("Iron hide: Armor 5+ without armour, +1 to the Armor rolls of armour worn (p. 53)", () => {
    let s = blank();
    only(s, "samson");
    skills(s, "samson", ["iron-hide"]);
    equip(s, "samson", [null]);
    put(s, 12, "walker");
    s.zombieDeck = QUIET.slice();
    s = send(s, "end", { survivor: "samson" }, dice(5));
    expect(sv(s, "samson").wounds).toBe(0);
    equip(s, "samson", [null], "plate-armor#1");
    s.zombieDeck = QUIET.slice();
    s = send(s, "end", { survivor: "samson" }, dice(2));
    expect(sv(s, "samson").wounds).toBe(0);
  });
  it("Roll 6: +1 die: each natural 6 rolls one more die, and so on (p. 53)", () => {
    let s = blank();
    only(s, "ann");
    skills(s, "ann", ["roll6-combat"]);
    equip(s, "ann", ["sword#1"]);
    put(s, 12, "walker", 3);
    s = send(s, "attack", { survivor: "ann", mode: "melee", weapons: ["sword#1"] }, dice(6, 1, 6, 4));
    expect(count(s, 12)).toBe(0);
  });
  it("+1 to dice roll: Ranged adds 1 to each die, never above 6 (p. 51)", () => {
    let s = blank();
    only(s, "silas");
    skills(s, "silas", ["plus1-roll-ranged"]);
    equip(s, "silas", ["short-bow#1"]);
    put(s, 6, "walker");
    s = send(s, "attack", { survivor: "silas", mode: "ranged", weapons: ["short-bow#1"], zone: 6 }, dice(2));
    expect(count(s, 6)).toBe(0);
  });
  it("+1 die: Combat adds a die to each weapon used (p. 51)", () => {
    let s = blank();
    only(s, "samson");
    skills(s, "samson", ["plus1-die-combat"]);
    equip(s, "samson", ["hammer#1"]);
    put(s, 12, "fatty", 2);
    s = send(s, "attack", { survivor: "samson", mode: "melee", weapons: ["hammer#1"] }, dice(4, 4));
    expect(count(s, 12)).toBe(0);
  });
  it("+1 free Combat Action pays for a Melee, Ranged or Magic Action only (p. 51)", () => {
    let s = blank();
    only(s, "ann");
    skills(s, "ann", ["plus1-free-combat"]);
    equip(s, "ann", ["sword#1"]);
    put(s, 12, "walker");
    s = send(s, "attack", { survivor: "ann", mode: "melee", weapons: ["sword#1"] }, dice(1, 1));
    expect(sv(s, "ann").actions).toBe(0);
    s = send(s, "move", { survivor: "ann", to: 11 }); // the Walker costs 1 more Action
    expect(sv(s, "ann").actions).toBe(2);
  });
  it("Melee hits are the player's to divide: a Walker before the Runner if asked (p. 33)", () => {
    let s = blank();
    only(s, "clovis");
    skills(s, "clovis", []);
    equip(s, "clovis", ["short-sword#1"]);
    put(s, 12, "walker");
    put(s, 12, "runner");
    s = send(s, "attack", { survivor: "clovis", mode: "melee", weapons: ["short-sword#1"], order: ["walker"] }, dice(5));
    expect(count(s, 12, "walker")).toBe(0);
    expect(count(s, 12, "runner")).toBe(1);
  });
});

describe("Enchantments (p. 22) and their cards", () => {
  it("Speed: a Survivor in a Zone without Zombies moves up to two Zones for free", () => {
    let s = blank();
    equip(s, "baldric", ["speed#1"]);
    s = send(s, "enchant", { survivor: "baldric", card: "speed#1", target: "clovis", path: [6, 5] });
    expect(sv(s, "clovis").zone).toBe(5);
    expect(sv(s, "clovis").actions).toBe(0);
    const t = blank();
    equip(t, "baldric", ["speed#1"]);
    put(t, 12, "walker");
    expect(refusal(t, "enchant", { survivor: "baldric", card: "speed#1", target: "clovis", path: [6] })).toMatch(/without Zombies/);
  });
  it("Repulse: the Zombies of a Zone in sight are pushed one Zone farther from the caster", () => {
    let s = blank();
    equip(s, "baldric", ["repulse#1"]);
    put(s, 6, "walker", 2);
    expect(refusal(s, "enchant", { survivor: "baldric", card: "repulse#1", zone: 6, to: 12 })).toMatch(/farther/);
    s = send(s, "enchant", { survivor: "baldric", card: "repulse#1", zone: 6, to: 5 });
    expect(count(s, 5, "walker")).toBe(2);
    expect(count(s, 6)).toBe(0);
  });
  it("Invisibility: the Zombies ignore the Survivor until the end of the Round", () => {
    let s = blank();
    only(s, "baldric");
    equip(s, "baldric", ["invisibility#1"]);
    put(s, 12, "walker");
    s = send(s, "enchant", { survivor: "baldric", card: "invisibility#1", target: "baldric" });
    s.zombieDeck = QUIET.slice();
    s = send(s, "end", { survivor: "baldric" }, noDice);
    expect(sv(s, "baldric").wounds).toBe(0);
    expect(sv(s, "baldric").invisible).toBe(false);
  });
  it("Torch: two cards drawn when Searching (the card's text)", () => {
    let s = send(blank(), "move", { survivor: "clovis", to: 11 });
    equip(s, "clovis", ["torch#1"]);
    s.equipment = ["sword#1", "axe#1", "dagger#1"];
    s = send(s, "search", { survivor: "clovis" });
    expect(sv(s, "clovis").found).toEqual(["sword#1", "axe#1"]);
  });
  it("Food: discarded for 1 experience point, free (ZBP-10)", () => {
    let s = blank();
    equip(s, "ann", [null], null, ["apples#1"]);
    s = send(s, "eat", { survivor: "ann", card: "apples#1" });
    expect(sv(s, "ann").xp).toBe(1);
    expect(sv(s, "ann").backpack).toEqual([]);
    expect(sv(s, "ann").actions).toBe(0);
  });
  it("Magic Action: two identical Dual spells cast together (pp. 32, 35)", () => {
    let s = blank();
    only(s, "baldric");
    skills(s, "baldric", []);
    equip(s, "baldric", ["mana-blast#1", "mana-blast-start#1"]);
    put(s, 6, "walker", 2);
    s = send(s, "attack", { survivor: "baldric", mode: "magic", weapons: ["mana-blast#1", "mana-blast-start#1"], zone: 6 }, dice(4, 4));
    expect(count(s, 6)).toBe(0);
    expect(s.noise[12]).toBe(1);
  });
  it("Orcish Crossbow: a Melee and a Ranged weapon (p. 13)", () => {
    let s = blank();
    only(s, "samson");
    skills(s, "samson", []);
    equip(s, "samson", ["orcish-crossbow#1"]);
    put(s, 12, "fatty");
    s = send(s, "attack", { survivor: "samson", mode: "melee", weapons: ["orcish-crossbow#1"] }, dice(3, 1));
    expect(count(s, 12)).toBe(0);
    put(s, 6, "fatty");
    s = send(s, "attack", { survivor: "samson", mode: "ranged", weapons: ["orcish-crossbow#1"], zone: 6 }, dice(3, 1));
    expect(count(s, 6)).toBe(0);
    expect(refusal(s, "attack", { survivor: "samson", mode: "ranged", weapons: ["orcish-crossbow#1"], zone: 6 })).toMatch(/reloaded/);
  });
});

describe("Vault artifacts (p. 37) and the End Phase (p. 8)", () => {
  it("an Action takes a Vault card; not a Search, so again for a second card", () => {
    let s = blank({ quest: "q1" });
    only(s, "clovis");
    sv(s, "clovis").zone = board(s).zones.findIndex((z) => z.vault === "yellow");
    equip(s, "clovis", [null]);
    s.vaults.yellow = ["inferno#1", "orcish-crossbow#1"];
    s = send(s, "artifact", { survivor: "clovis", card: "inferno#1" });
    s = send(s, "arrange", { survivor: "clovis", layout: { hands: ["inferno#1", null], body: null, backpack: [] } });
    s = send(s, "artifact", { survivor: "clovis", card: "orcish-crossbow#1" });
    expect(sv(s, "clovis").actions).toBe(2);
    expect(s.artifactsTaken).toBe(2);
    s = send(s, "arrange", { survivor: "clovis", layout: { hands: ["inferno#1", "orcish-crossbow#1"], body: null, backpack: [] } });
    expect(refusal(s, "search", { survivor: "clovis" })).toMatch(/Vaults cannot/);
  });
  it("Noise tokens are removed, reloadable weapons reloaded, and the first player passes on", () => {
    let s = blank({ survivors: ["clovis", "ann"], seats: 2 });
    s = send(s, "noise", { survivor: "clovis" });
    expect(s.noise[12]).toBe(1);
    s = send(s, "end", { survivor: "clovis" });
    s.zombieDeck = QUIET.slice();
    s = send(s, "end", { survivor: "ann" }, noDice, 1);
    expect(s.round).toBe(2);
    expect(s.noise.every((n) => n === 0)).toBe(true);
    expect(s.first).toBe(1);
    expect(s.turn).toBe(1);
  });
});
