/** Test helpers: a quiet board, dice that fail on an unexpected roll, commands that must pass or must be refused. */
import { expect } from "vitest";
import type { ZType } from "../rules/data";
import { seeded, type Random } from "../rules/random";
import type { Shared } from "../rules/state";
import { board } from "./core";
import { newGame, runCommand, type NewGameOptions } from "./session";

/** Dice: each value is one d6 result, in order; any other call to random fails the test. */
export function dice(...values: number[]): Random {
  const left = values.slice();
  return () => {
    const v = left.shift();
    if (v === undefined) throw new Error("An unexpected die roll.");
    return (v - 1) / 6 + 0.01;
  };
}
export const noDice: Random = () => {
  throw new Error("An unexpected die roll.");
};

/** A game of a quest with no Zombies on the board, the Survivors in their starting Zone. */
export function blank(opts: Partial<NewGameOptions> & { quest?: string } = {}): Shared {
  const s = newGame({ quest: opts.quest ?? "q0", survivors: opts.survivors ?? ["ann", "baldric", "clovis", "nelly", "samson", "silas"], ...opts }, seeded(1));
  s.zombies = [];
  return s;
}

export function put(s: Shared, zone: number, type: ZType, n = 1): void {
  const g = s.zombies.find((x) => x.zone === zone && x.type === type);
  if (g) g.n += n;
  else s.zombies.push({ zone, type, n });
}
/** The Zone of a cell of the board (row, column, counting cells). */
export function at(s: Shared, r: number, c: number): number {
  return board(s).grid[r][c];
}
export function count(s: Shared, zone: number, type?: ZType): number {
  return s.zombies.filter((g) => g.zone === zone && (!type || g.type === type)).reduce((a, g) => a + g.n, 0);
}

/** Give a Survivor cards (instance ids) in Hand, Body and Backpack. */
export function equip(s: Shared, id: string, hands: (string | null)[], body: string | null = null, backpack: string[] = []): void {
  const sv = s.survivors.find((x) => x.id === id)!;
  sv.hands = [hands[0] ?? null, hands[1] ?? null];
  sv.body = body;
  sv.backpack = backpack;
}
export function sv(s: Shared, id: string) {
  return s.survivors.find((x) => x.id === id)!;
}
/** Take every Survivor but these off the board (they have played this Round). */
export function only(s: Shared, ...ids: string[]): void {
  for (const x of s.survivors) if (!ids.includes(x.id)) x.state = "escaped";
}

export function send(s: Shared, type: string, args: Record<string, unknown>, random: Random = noDice, seat = 0): Shared {
  const out = runCommand(s, { zone: null, survivor: null }, { type, args: { seat, ...args } }, { random });
  expect(out.error, `${type} refused`).toBeUndefined();
  return out.shared;
}
export function refusal(s: Shared, type: string, args: Record<string, unknown>, random: Random = noDice, seat = 0): string {
  const out = runCommand(s, { zone: null, survivor: null }, { type, args: { seat, ...args } }, { random });
  expect(out.error, `${type} accepted`).toBeDefined();
  return out.error!;
}
