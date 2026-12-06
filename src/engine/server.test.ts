import { describe, expect, it } from "vitest";
import { seeded } from "../rules/random";
import { act, create, mayAct, summary, viewFor } from "./server";

describe("server: whose decision, and what each seat sees", () => {
  it("only the seat whose Survivor plays may act; a command speaks for its sender only", () => {
    const g = create({ quest: "q0", seats: 2, survivors: ["clovis", "ann"] }, seeded(4));
    expect(g.shared.survivors.map((x) => x.seat)).toEqual([0, 1]);
    const move = { type: "move", args: { survivor: "clovis", to: 11 } };
    expect(mayAct(g, 1, move)).toMatch(/Waiting for/);
    expect(mayAct(g, 0, { type: "move", args: { survivor: "clovis", to: 11, seat: 1 } })).toMatch(/sender/);
    const r = act(g, 0, move, seeded(1));
    expect(r.error).toBeUndefined();
    expect(r.stored.shared.survivors[0].zone).toBe(11);
    const bad = act(r.stored, 0, { type: "move", args: { survivor: "ann", to: 6 } }, seeded(1));
    expect(bad.error).toMatch(/not this player's Survivor/);
    expect(bad.stored).toBe(r.stored);
  });
  it("the decks' order, face-down Objective colours and unopened Vaults are hidden from every view", () => {
    const g = create({ quest: "q2" }, seeded(9));
    const hidden = g.shared.objectives.filter((o) => o.color !== "red");
    expect(hidden.length).toBe(2);
    for (const seat of [0, null]) {
      const v = viewFor(g, seat);
      expect(v.shared.equipment).toEqual([]);
      expect(v.shared.zombieDeck).toEqual([]);
      expect(v.counts.equipment).toBe(g.shared.equipment.length);
      expect(v.counts.zombies).toBe(g.shared.zombieDeck.length);
      expect(v.shared.objectives.every((o) => o.color === "red")).toBe(true);
      expect(v.shared.vaults.yellow).toEqual([]);
      expect(v.counts.vaults.yellow).toBe(1);
      expect(JSON.stringify(v)).not.toMatch(/"(blue|green)"[^}]*"taken":false/);
    }
    expect(viewFor(g, null).choices).toEqual([]);
    expect(viewFor(g, 0).choices.length).toBeGreaterThan(0);
  });
  it("a summary for the site's list of games", () => {
    const g = create({ quest: "q0" }, seeded(2));
    const s = summary(g);
    expect(s.label).toMatch(/Danse Macabre/);
    expect(s.won).toBeNull();
    expect(s.survivors.length).toBe(6);
  });
});
