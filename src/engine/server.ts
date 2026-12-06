/**
 * What the members site's games layer calls (playbook 03 "The server", 06 "What a new game supplies"): create,
 * waitingFor, mayAct, act, viewFor, summary. The same code runs at one screen.
 *
 * The game is cooperative; the hidden information is the order of the Equipment and Zombie decks, which face-down
 * Objective is blue or green until it is taken, the Vault artifacts not yet taken (until a door of their Vault is
 * open) and the cards still set aside. Every view (seats and spectator alike) hides them the same way; the decks are
 * given as counts, the discards in full.
 */
import { choicesFor, type Choice } from "./choices";
import { newGame, runCommand, waitingFor, type Command, type Local, type NewGameOptions } from "./session";
import { questDef } from "../rules/data";
import { boardFor } from "../rules/map";
import type { Random } from "../rules/random";
import type { Pending, Seat, Shared } from "../rules/state";

export const SPECTATOR_VIEW = true;

export type Stored = { v: 1; shared: Shared; locals: Local[] };

export function create(opts: NewGameOptions, random: Random): Stored {
  const shared = newGame(opts, random);
  return { v: 1, shared, locals: shared.seats.map(() => ({ zone: null, survivor: null })) };
}

/** Refuse a command from a seat the game is not waiting on, with a sentence saying whose decision it is. */
export function mayAct(stored: Stored, seat: Seat, command: Command): string | null {
  const s = stored.shared;
  if (!Number.isInteger(seat) || seat < 0 || seat >= s.seats.length) return "No such seat.";
  if (command.type === "select") return null;
  if (command.args && command.args.seat !== undefined && command.args.seat !== seat) return "A command speaks for its sender's seat only.";
  if (command.type === "discard" || command.type === "eat") return s.phase === "over" ? "The game is over." : null;
  const waiting = waitingFor(s);
  if (!waiting.includes(seat)) return waiting.length ? `Waiting for ${waiting.map((w) => s.seats[w].name).join(" or ")}.` : "The game is over.";
  return null;
}

export type ActResult = { stored: Stored; error?: string; changed: boolean; rolled: boolean };

/** Run a command for a seat. Returns the same `stored` object when nothing changed. */
export function act(stored: Stored, seat: Seat, command: Command, random: Random): ActResult {
  const refusal = mayAct(stored, seat, command);
  if (refusal) return { stored, error: refusal, changed: false, rolled: false };
  const args = command.args && typeof command.args === "object" && !Array.isArray(command.args) ? command.args : {};
  const out = runCommand(stored.shared, stored.locals[seat], { type: String(command.type), args: { ...args, seat } }, { random });
  if (out.error) return { stored, error: out.error, changed: false, rolled: false };
  if (out.shared === stored.shared && out.local === stored.locals[seat]) return { stored, changed: false, rolled: false };
  const locals = stored.locals.slice();
  locals[seat] = out.local;
  return { stored: { ...stored, shared: out.shared, locals }, changed: true, rolled: Boolean(out.rolled) };
}

export interface View {
  shared: Shared;
  you: Seat | null;
  local: Local | null;
  waiting: Seat[];
  counts: { equipment: number; zombies: number; vaults: Record<string, number> };
  pending: Pending | null;
  deciding: { seat: Seat; prompt: string } | null;
  choices: Choice[];
}

/** What a seat (or, with null, a spectator) may see. */
export function viewFor(stored: Stored, seat: Seat | null): View {
  const src = stored.shared;
  const s = structuredClone(src) as Shared;
  const b = boardFor(src.quest);
  s.equipment = [];
  s.zombieDeck = [];
  s.artifacts = [];
  s.tasks = [];
  // Face-down Objectives show as red until taken.
  s.objectives = s.objectives.map((o) => (o.taken ? o : { ...o, color: "red" }));
  const vaults: Record<string, number> = {};
  for (const color of ["yellow", "violet"] as const) {
    vaults[color] = src.vaults[color].length;
    const open = b.doors.some((d, i) => d.vault === color && src.doors[i]);
    if (!open) s.vaults[color] = [];
  }
  const mine = src.pending && src.pending.seat === seat ? s.pending : null;
  return {
    shared: s,
    you: seat,
    local: seat === null ? null : stored.locals[seat],
    waiting: waitingFor(src),
    counts: { equipment: src.equipment.length, zombies: src.zombieDeck.length, vaults },
    pending: mine,
    deciding: src.pending && !mine ? { seat: src.pending.seat, prompt: src.pending.prompt } : null,
    choices: seat === null ? [] : choicesFor(src, seat),
  };
}

export function summary(stored: Stored): { label: string; phase: string; round: number; current: Seat | null; won: boolean | null; survivors: { name: string; xp: number; wounds: number; state: string }[] } {
  const s = stored.shared;
  return {
    label: `Zombicide: Black Plague, ${questDef(s.quest).title}`,
    phase: s.phase,
    round: s.round,
    current: s.phase === "over" ? null : (waitingFor(s)[0] ?? null),
    won: s.result ? s.result.won : null,
    survivors: s.survivors.map((x) => ({ name: x.name, xp: x.xp, wounds: x.wounds, state: x.state })),
  };
}

export { runCommand, newGame, choicesFor, waitingFor };
export type { Command, Local, NewGameOptions, Choice };
