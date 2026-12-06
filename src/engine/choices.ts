/**
 * Every legal command for a seat now, each with a label: the harness's buttons and the random-play probe's moves.
 * The command layer decides; this only proposes (a proposal it refuses is a bug the probe reports).
 */
import { cardDef, cardName, questDef, ZTYPES } from "../rules/data";
import { openNeighbours, sight } from "../rules/map";
import type { Seat, Shared, Survivor } from "../rules/state";
import { affordable, canAct } from "./actions";
import { board, inHand, inventory, playing, skillName, zombiesIn, zoneName } from "./core";
import { isLocked } from "./quest";
import type { Command } from "./session";
import { waitingFor } from "./session";

export interface Choice { label: string; command: Command }

function c(label: string, type: string, args: Record<string, unknown>): Choice {
  return { label, command: { type, args } };
}

export function choicesFor(s: Shared, seat: Seat): Choice[] {
  if (!waitingFor(s).includes(seat)) return [];
  const p = s.pending;
  if (p) return pendingChoices(s, p);
  const out: Choice[] = [];
  const mine = playing(s).filter((x) => x.seat === seat && !x.done && (!s.active || s.active === x.id));
  for (const sv of mine) out.push(...survivorChoices(s, sv));
  return out;
}

function pendingChoices(s: Shared, p: NonNullable<Shared["pending"]>): Choice[] {
  switch (p.kind) {
    case "wounds": {
      const here = playing(s).filter((x) => x.zone === p.zone && !x.invisible);
      const out = here.map((x) => c(`All ${p.n + p.abomination} Wounds to ${x.name}`, "wounds", { alloc: { [x.id]: p.n }, abom: { [x.id]: p.abomination } }));
      const alloc: Record<string, number> = {};
      const abom: Record<string, number> = {};
      for (let i = 0; i < p.n; i++) alloc[here[i % here.length].id] = (alloc[here[i % here.length].id] ?? 0) + 1;
      for (let i = 0; i < p.abomination; i++) abom[here[i % here.length].id] = (abom[here[i % here.length].id] ?? 0) + 1;
      out.push(c("Share the Wounds in turn", "wounds", { alloc, abom }));
      return out;
    }
    case "armorReroll":
      return [c("Re-roll with the Shield", "shield", { yes: true }), c("Keep the roll", "shield", { yes: false })];
    case "reroll":
      return [c(`Re-roll (${cardName(p.card)})`, "reroll", { yes: true }), c("Keep the roll", "reroll", { yes: false })];
    case "skill":
      return p.options.map((k) => c(`Take ${skillName(k)}`, "skill", { skill: k }));
    case "removeSpawn":
      return s.spawns.map((t, i) => c(`Remove the Spawn Zone in ${zoneName(s, t.zone)}`, "removeSpawn", { spawn: i }));
  }
}

/** Layouts for placing found cards: keep each found card in the Backpack if there is room (or in a free Hand), or discard it. */
function placeChoices(sv: Survivor): Choice[] {
  const base = { hands: sv.hands.slice() as [string | null, string | null], body: sv.body, backpack: sv.backpack.slice() };
  const keep = structuredClone(base);
  for (const card of sv.found) {
    const d = cardDef(card);
    if (d.slot === "none") continue;
    if (d.slot === "hand" && keep.hands[0] === null) keep.hands[0] = card;
    else if (d.slot === "hand" && keep.hands[1] === null) keep.hands[1] = card;
    else if (d.slot === "body" && keep.body === null) keep.body = card;
    else if (keep.backpack.length < 5) keep.backpack.push(card);
  }
  const out = [c(`${sv.name}: keep ${sv.found.map(cardName).join(", ")}`, "arrange", { survivor: sv.id, layout: keep })];
  // Equip a found weapon in the first Hand, the old one to the Backpack.
  for (const card of sv.found) {
    if (cardDef(card).slot !== "hand" || base.backpack.length >= 5) continue;
    const l = structuredClone(base);
    if (l.hands[0]) l.backpack.push(l.hands[0]);
    l.hands[0] = card;
    out.push(c(`${sv.name}: take ${cardName(card)} in Hand`, "arrange", { survivor: sv.id, layout: l }));
  }
  out.push(c(`${sv.name}: discard what was found`, "arrange", { survivor: sv.id, layout: base }));
  return out;
}

function survivorChoices(s: Shared, sv: Survivor): Choice[] {
  if (sv.found.length) return placeChoices(sv);
  const out: Choice[] = [];
  const b = board(s);
  const n = sv.name;
  const id = sv.id;
  const exit = questDef(s.quest).map.exit.some((e) => e.zone === sv.zone) && zombiesIn(s, sv.zone) === 0;
  if (canAct(sv)) {
    const here = zombiesIn(s, sv.zone);
    const other = affordable(sv, "other");
    if (affordable(sv, "move", sv.skills.includes("slippery") ? 0 : here))
      for (const z of openNeighbours(b, s.doors, sv.zone)) out.push(c(`${n}: move to ${zoneName(s, z)}`, "move", { survivor: id, to: z }));
    if (other && b.zones[sv.zone].kind === "building" && !here && !sv.searched) out.push(c(`${n}: search`, "search", { survivor: id }));
    const held = inHand(sv);
    b.doors.forEach((d, i) => {
      if (!other || s.doors[i] || !d.zones.includes(sv.zone) || isLocked(s, i)) return;
      const w = held.find((x) => cardDef(x).door);
      if (w) out.push(c(`${n}: open the ${d.vault ? `${d.vault} Vault ` : ""}door with ${cardName(w)}`, "open", { survivor: id, door: i, weapon: w }));
    });
    const seen = sight(b, s.doors, sv.zone);
    for (const mode of ["melee", "ranged", "magic"] as const) {
      if (!affordable(sv, mode)) continue;
      const ws = held.filter((x) => cardDef(x)[mode] && !(mode === "ranged" && sv.empty.includes(x)));
      const sets: string[][] = ws.map((w) => [w]);
      for (let i = 0; i < ws.length; i++)
        for (let j = i + 1; j < ws.length; j++)
          if (cardDef(ws[i]).name === cardDef(ws[j]).name && (cardDef(ws[i]).dual || (mode === "melee" && sv.skills.includes("swordmaster")))) sets.push([ws[i], ws[j]]);
      for (const set of sets) {
        const st = cardDef(set[0])[mode]!.stats;
        const label = set.map(cardName).join(" + ");
        if (mode === "melee") {
          if (here) out.push(c(`${n}: attack with ${label}`, "attack", { survivor: id, mode, weapons: set }));
          continue;
        }
        for (const [z, r] of seen) {
          if (!zombiesIn(s, z)) continue;
          if ((r < st[0] && !(r === 0 && sv.skills.includes("point-blank"))) || r > st[1]) continue;
          out.push(c(`${n}: ${mode === "magic" ? "cast" : "shoot"} ${label} at ${zoneName(s, z)}`, "attack", { survivor: id, mode, weapons: set, zone: z }));
        }
      }
    }
    if (other && held.some((x) => sv.empty.includes(x))) out.push(c(`${n}: reload`, "reload", { survivor: id }));
    for (const card of held) {
      const d = cardDef(card);
      if (d.kind === "bile" && other) for (const [z, r] of seen) if (r <= 1) out.push(c(`${n}: throw Dragon Bile into ${zoneName(s, z)}`, "bile", { survivor: id, card, zone: z }));
      if (d.kind === "torch" && other) for (const z of s.bile) if ((seen.get(z) ?? 9) <= 1) out.push(c(`${n}: set fire to the Dragon Bile in ${zoneName(s, z)}`, "ignite", { survivor: id, card, zone: z }));
      if (d.kind === "enchantment" && !sv.cast.includes(card) && affordable(sv, "enchant")) {
        for (const t of playing(s)) {
          if (!seen.has(t.zone)) continue;
          if (d.id === "healing" && t.wounds > 0) out.push(c(`${n}: heal ${t.name}`, "enchant", { survivor: id, card, target: t.id }));
          if (d.id === "invisibility") out.push(c(`${n}: make ${t.name} invisible`, "enchant", { survivor: id, card, target: t.id }));
          if (d.id === "speed" && !zombiesIn(s, t.zone))
            for (const z of openNeighbours(b, s.doors, t.zone)) {
              out.push(c(`${n}: speed ${t.name} to ${zoneName(s, z)}`, "enchant", { survivor: id, card, target: t.id, path: [z] }));
              if (!zombiesIn(s, z))
                for (const z2 of openNeighbours(b, s.doors, z))
                  if (z2 !== t.zone) out.push(c(`${n}: speed ${t.name} to ${zoneName(s, z2)} by ${zoneName(s, z)}`, "enchant", { survivor: id, card, target: t.id, path: [z, z2] }));
            }
        }
      }
    }
    if (other && sv.skills.includes("bloodlust-melee"))
      for (const z of openNeighbours(b, s.doors, sv.zone)) {
        if (zombiesIn(s, z)) out.push(c(`${n}: Bloodlust into ${zoneName(s, z)}`, "bloodlust", { survivor: id, path: [z] }));
        else for (const z2 of openNeighbours(b, s.doors, z)) if (z2 !== sv.zone && zombiesIn(s, z2)) out.push(c(`${n}: Bloodlust into ${zoneName(s, z2)}`, "bloodlust", { survivor: id, path: [z, z2] }));
      }
    if (other && s.objectives.some((o) => o.zone === sv.zone && !o.taken)) out.push(c(`${n}: take the Objective`, "take", { survivor: id }));
    const z = b.zones[sv.zone];
    if (other && z.kind === "vault") for (const card of s.vaults[z.vault!]) out.push(c(`${n}: take ${cardName(card)} from the Vault`, "artifact", { survivor: id, card }));
    for (const other of playing(s))
      if (other !== sv && other.zone === sv.zone && inventory(other).length && affordable(sv, "other")) {
        // Take the other's first card into the Backpack, if there is room.
        const card = inventory(other)[0];
        if (sv.backpack.length >= 5) continue;
        const mine = { hands: sv.hands, body: sv.body, backpack: [...sv.backpack, card] };
        const theirs = {
          hands: other.hands.map((x) => (x === card ? null : x)),
          body: other.body === card ? null : other.body,
          backpack: other.backpack.filter((x) => x !== card),
        };
        out.push(c(`${n}: take ${cardName(card)} from ${other.name}`, "trade", { survivor: id, other: other.id, layout: mine, otherLayout: theirs }));
      }
    if (other) out.push(c(`${n}: make Noise`, "noise", { survivor: id }));
  }
  for (const card of inventory(sv)) if (cardDef(card).kind === "food") out.push(c(`${n}: eat ${cardName(card)}`, "eat", { survivor: id, card }));
  if (exit) out.push(c(`${n}: escape through the Exit`, "end", { survivor: id, escape: true }));
  out.push(c(`${n}: end the Turn`, "end", { survivor: id }));
  return out;
}

export { ZTYPES };
