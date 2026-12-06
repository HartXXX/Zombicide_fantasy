/**
 * The Survivors' Actions (rulebook pp. 19-22, 32-36) and the Skills of the six core Survivors (pp. 51-55).
 * Every check is here, in the command layer: online, any command can be sent by hand.
 */
import { cardDef, cardName, questDef, ZOMBIE_STATS, type ZType } from "../rules/data";
import { distances, openNeighbours, sight } from "../rules/map";
import { shuffled } from "../rules/random";
import type { AttackRoll, Shared, Survivor } from "../rules/state";
import {
  actionLimit, applyLayout, available, board, checkLayout, countOf, discard, drawEquipment, gainXp, inHand, inventory, log,
  playing, refuse, removeCard, removeZombie, roll, survivor, wound, zname, zombiesIn, zoneName, type Env,
} from "./core";
import { event, isLocked } from "./quest";
import { armorFor, necromancerAppears, necromancerKilled, place, revealBuilding } from "./zombies";

// ---------------------------------------------------------------------------------------------------------------
// Spending Actions

export type Kind = "move" | "melee" | "ranged" | "magic" | "enchant" | "other";
const TOKENS: Record<Kind, string[]> = {
  move: ["hitrun", "move"],
  melee: ["bloodlust", "melee", "combat"],
  ranged: ["ranged", "combat"],
  magic: ["magic", "spell", "combat"],
  enchant: ["spell"],
  other: [],
};

/** Spend an Action of a kind (free Actions first, the most specific first), plus `extra` ordinary Actions. */
function spend(sv: Survivor, kind: Kind, extra = 0): string | null {
  const token = TOKENS[kind].find((t) => sv.free.includes(t)) ?? null;
  const ordinary = (token ? 0 : 1) + (token === "hitrun" ? 0 : extra);
  if (sv.actions + ordinary > actionLimit(sv)) refuse(`${sv.name} has no Action left for this${extra ? ` (leaving a Zone with Zombies costs ${extra} more, p. 19)` : ""}.`);
  if (token) sv.free.splice(sv.free.indexOf(token), 1);
  sv.actions += ordinary;
  // Bloodlust's Melee Action and Hit & run's Move are to be used at once (p. 52).
  sv.free = sv.free.filter((t) => t !== "bloodlust" && t !== "hitrun");
  sv.arranging = false;
  return token;
}

export function canAct(sv: Survivor): boolean {
  return sv.actions < actionLimit(sv) || sv.free.length > 0;
}

/** Whether the Survivor can pay for an Action of this kind now (with `extra` ordinary Actions on top). */
export function affordable(sv: Survivor, kind: Kind, extra = 0): boolean {
  const token = TOKENS[kind].find((t) => sv.free.includes(t)) ?? null;
  return sv.actions + (token ? 0 : 1) + (token === "hitrun" ? 0 : extra) <= actionLimit(sv);
}

function noise(s: Shared, sv: Survivor): void {
  s.noise[sv.zone]++;
  sv.invisible = false;
}

function rangeTo(s: Shared, sv: Survivor, zone: number): number | undefined {
  return sight(board(s), s.doors, sv.zone).get(zone);
}

function needCard(sv: Survivor, card: unknown, kinds: string[]): string {
  if (typeof card !== "string" || !inHand(sv).includes(card)) refuse(`${sv.name} must hold that card in Hand.`);
  if (!kinds.includes(cardDef(card).kind)) refuse(`${cardName(card)} cannot be used for that.`);
  return card;
}

// ---------------------------------------------------------------------------------------------------------------
// Move, Bloodlust (pp. 19, 52)

export function move(s: Shared, sv: Survivor, to: unknown): void {
  const b = board(s);
  if (typeof to !== "number" || !openNeighbours(b, s.doors, sv.zone).includes(to)) refuse("A Move goes to a Zone sharing an open edge or an open door with the Survivor's (p. 11).");
  const here = zombiesIn(s, sv.zone);
  spend(sv, "move", sv.skills.includes("slippery") ? 0 : here);
  log(s, `${sv.name} moves to ${zoneName(s, to)}.`);
  sv.zone = to;
}

export function bloodlust(s: Shared, sv: Survivor, path: unknown): void {
  if (!sv.skills.includes("bloodlust-melee")) refuse(`${sv.name} has no Bloodlust Skill.`);
  const b = board(s);
  if (!Array.isArray(path) || path.length < 1 || path.length > 2) refuse("Bloodlust: Melee moves up to two Zones (p. 52).");
  let at = sv.zone;
  path.forEach((z, i) => {
    if (typeof z !== "number" || !openNeighbours(b, s.doors, at).includes(z)) refuse("Each step goes to a joined Zone.");
    if (i < path.length - 1 && zombiesIn(s, z) > 0) refuse("Entering a Zone with Zombies ends the move (p. 19).");
    at = z;
  });
  if (zombiesIn(s, at) === 0) refuse("Bloodlust ends in a Zone containing at least one Zombie (p. 52).");
  spend(sv, "other"); // no extra Actions for Zombies left behind: the Skill names one Action (ZBP-8)
  sv.zone = at;
  sv.free.push("bloodlust");
  log(s, `${sv.name} rushes to ${zoneName(s, at)} (Bloodlust: Melee) with a free Melee Action.`);
}

// ---------------------------------------------------------------------------------------------------------------
// Search (p. 19)

export function search(s: Shared, sv: Survivor, env: Env): void {
  const z = board(s).zones[sv.zone];
  if (z.kind !== "building") refuse(`Only building Zones can be Searched${z.kind === "vault" ? "; Vaults cannot (p. 36)" : ""} (p. 19).`);
  if (zombiesIn(s, sv.zone) > 0) refuse("A Zone with Zombies cannot be Searched (p. 19).");
  if (sv.searched) refuse("A Survivor Searches once per Turn (p. 19).");
  spend(sv, "other");
  sv.searched = true;
  const torch = inHand(sv).some((c) => cardDef(c).kind === "torch");
  const draws = torch ? 2 : 1;
  for (let i = 0; i < draws; i++) {
    const card = drawEquipment(s, env);
    if (!card) {
      log(s, "The Equipment deck is empty.");
      break;
    }
    if (cardDef(card).kind === "ambush") {
      log(s, `${sv.name} Searches: Aaahh!! A Walker appears.`);
      discard(s, card);
      if (place(s, sv.zone, "walker", 1)) s.tasks.unshift({ k: "activate", types: ["walker"], why: "miniatures" });
      continue;
    }
    sv.found.push(card);
    log(s, `${sv.name} Searches and finds ${cardName(card)}.`);
  }
  sv.arranging = true;
}

// ---------------------------------------------------------------------------------------------------------------
// Inventory: reorganise, trade, discard (pp. 17, 20)

function sameCards(a: string[], b: string[]): boolean {
  return a.length === b.length && [...a].sort().join() === [...b].sort().join();
}

/** Reorganise: one Action, or free right after a Search or taking a card. Cards left out are discarded. */
export function arrange(s: Shared, sv: Survivor, layout: unknown): void {
  const l = checkLayout(sv, layout);
  const have = [...inventory(sv), ...sv.found];
  const put = [...l.hands, l.body, ...l.backpack].filter((c): c is string => c !== null);
  for (const c of put) if (!have.includes(c)) refuse(`${sv.name} does not have ${cardName(c)}.`);
  const free = sv.arranging || sv.found.length > 0;
  if (!free) {
    if (sameCards(put, inventory(sv)) && JSON.stringify(l) === JSON.stringify({ hands: sv.hands, body: sv.body, backpack: sv.backpack })) refuse("Nothing to reorganise.");
    spend(sv, "other");
  }
  for (const c of have) if (!put.includes(c)) {
    discard(s, c);
    log(s, `${sv.name} discards ${cardName(c)}.`);
  }
  applyLayout(sv, l);
  sv.empty = sv.empty.filter((c) => put.includes(c));
  sv.found = [];
  sv.arranging = false;
  log(s, `${sv.name} ${free ? "places the cards found" : "reorganises the inventory"}.`);
}

/** Trade with one Survivor in the same Zone (p. 20): one Action; both lay out their cards. */
export function trade(s: Shared, sv: Survivor, otherId: unknown, mine: unknown, theirs: unknown): void {
  const other = survivor(s, otherId);
  if (other === sv || other.state !== "playing" || other.zone !== sv.zone) refuse("Trade with another Survivor in the same Zone (p. 20).");
  if (board(s).zones[sv.zone] && sv.found.length) refuse("Place the cards found first.");
  const a = checkLayout(sv, mine);
  const b = checkLayout(other, theirs);
  const pool = [...inventory(sv), ...inventory(other)];
  const put = [...a.hands, a.body, ...a.backpack, ...b.hands, b.body, ...b.backpack].filter((c): c is string => c !== null);
  for (const c of put) if (!pool.includes(c)) refuse(`${cardName(c)} is in neither inventory.`);
  spend(sv, "other");
  for (const c of pool) if (!put.includes(c)) discard(s, c);
  const empty = [...sv.empty, ...other.empty];
  applyLayout(sv, a);
  applyLayout(other, b);
  // A fired reloadable weapon passed on stays empty (p. 35).
  sv.empty = empty.filter((c) => inventory(sv).includes(c));
  other.empty = empty.filter((c) => inventory(other).includes(c));
  log(s, `${sv.name} trades with ${other.name}.`);
}

/** Discard any time, for free (p. 17). */
export function discardCard(s: Shared, sv: Survivor, card: unknown): void {
  if (typeof card !== "string") refuse("Name the card.");
  if (sv.found.includes(card)) sv.found.splice(sv.found.indexOf(card), 1);
  else removeCard(sv, card);
  discard(s, card);
  log(s, `${sv.name} discards ${cardName(card)}.`);
}

/** Food: discard for 1 experience point (the card's text; free, ZBP-10). */
export function eat(s: Shared, sv: Survivor, card: unknown): void {
  if (typeof card !== "string" || cardDef(card).kind !== "food" || !inventory(sv).includes(card)) refuse("Only a food card carried can be eaten.");
  removeCard(sv, card);
  discard(s, card);
  log(s, `${sv.name} eats ${cardName(card)} (+1 experience).`);
  gainXp(s, sv, 1);
}

// ---------------------------------------------------------------------------------------------------------------
// Doors (pp. 19-20, 36)

export function openDoor(s: Shared, sv: Survivor, doorArg: unknown, weapon: unknown, order: unknown, env: Env): void {
  const b = board(s);
  const i = Number(doorArg);
  const d = b.doors[i];
  if (!d || !d.zones.includes(sv.zone)) refuse("Open a door of the Survivor's Zone (p. 19).");
  if (s.doors[i]) refuse("That door is open.");
  if (isLocked(s, i)) refuse(lockReason(s, i));
  const card = needCard(sv, weapon, ["weapon"]);
  const how = cardDef(card).door;
  if (!how) refuse(`${cardName(card)} cannot open doors (p. 13).`);
  spend(sv, "other");
  if (how.noisy) noise(s, sv);
  let ok = how.roll === 0;
  if (!ok) {
    // Only the raw Dice value of the weapon: not a Melee Action (p. 19).
    const dice = roll(env, cardDef(card).melee?.stats[2] ?? 1);
    ok = dice.some((x) => x >= how.roll);
    log(s, `${sv.name} tries the door with ${cardName(card)}: ${dice.join(" ")} (${how.roll}+ needed).`);
  }
  if (!ok) {
    log(s, "The door holds.");
    return;
  }
  s.doors[i] = true;
  log(s, `${sv.name} opens the ${d.vault ? `${d.vault} Vault ` : d.color !== "neutral" ? `${d.color} ` : ""}door.`);
  for (const z of d.zones) {
    const bi = b.building[z];
    if (bi >= 0 && !s.revealed[bi]) {
      const ord = Array.isArray(order) ? order.map(Number) : undefined;
      if (ord && (ord.length !== b.buildings[bi].length || !b.buildings[bi].every((x) => ord.includes(x)))) refuse("The order names each Zone of the building once.");
      revealBuilding(s, bi, ord);
    }
  }
}

export function lockReason(s: Shared, door: number): string {
  const q = questDef(s.quest);
  const d = board(s).doors[door];
  const key = d.vault ? `vault:${d.vault}` : `door:${d.color}`;
  const need = q.locks?.[key];
  const what = d.vault ? `The ${d.vault} Vault door` : `The ${d.color} door`;
  return need === "all" ? `${what} cannot be opened until all the Objectives are taken (${q.title}).` : `${what} cannot be opened until the ${need} Objective is taken (${q.title}).`;
}

// ---------------------------------------------------------------------------------------------------------------
// Objectives and Vault artifacts (pp. 22, 36)

export function takeObjective(s: Shared, sv: Survivor, env: Env): void {
  const o = s.objectives.find((x) => x.zone === sv.zone && !x.taken);
  if (!o) refuse("No Objective in the Survivor's Zone.");
  const q = questDef(s.quest);
  spend(sv, "other");
  o.taken = true;
  log(s, `${sv.name} takes ${o.color === "red" ? "an" : `the ${o.color}`} Objective (+5 experience).`);
  gainXp(s, sv, 5);
  for (const t of s.spawns) if (t.color !== "necromancer" && !t.active && q.inactiveSpawns?.[t.color] === o.color) {
    t.active = true;
    log(s, `The ${t.color} Spawn Zone becomes active.`);
  }
  const effects = [o.color !== "red" ? q.onObjective?.[o.color] : undefined, q.onObjective?.any].filter(Boolean);
  for (const e of effects) {
    if (e === "necromancer") {
      // Q1: a Necromancer, else an Abomination, else nothing.
      if (!s.necromancer && available(s, "necromancer") > 0) s.tasks.unshift(...necromancerAppears(s, sv.zone));
      else if (available(s, "abomination") > 0) place(s, sv.zone, "abomination", 1);
      else log(s, "Necromancer and Abomination are both on the board: nothing happens.");
    } else if (e === "spawn") {
      log(s, "Infected! A Zombie spawn in the Objective's Zone.");
      s.tasks.unshift({ k: "spawn", zones: [sv.zone], index: 0, cards: 1, building: false, extra: false });
    } else if (e === "artifact") {
      if (s.artifacts.length) {
        const i = Math.floor(env.random() * s.artifacts.length) % s.artifacts.length;
        const card = s.artifacts.splice(i, 1)[0];
        sv.found.push(card);
        s.artifactsTaken += cardDef(card).vault ? 1 : 0;
        log(s, `${sv.name} gets ${cardName(card)}.`);
      }
    } else if (e === "dragon-bile") {
      let i = s.equipment.findIndex((c) => cardDef(c).kind === "bile");
      let from = s.equipment;
      if (i < 0) {
        from = s.equipmentDiscard;
        i = from.findIndex((c) => cardDef(c).kind === "bile");
      }
      if (i >= 0) {
        sv.found.push(from.splice(i, 1)[0]);
        log(s, `${sv.name} gets a Dragon Bile.`);
      }
      s.equipment = shuffled(s.equipment, env.random);
    }
  }
  if (sv.found.length) sv.arranging = true;
}

export function takeArtifact(s: Shared, sv: Survivor, card: unknown): void {
  const z = board(s).zones[sv.zone];
  if (z.kind !== "vault") refuse("Vault cards are taken in their Vault (p. 36).");
  const there = s.vaults[z.vault!];
  if (typeof card !== "string" || !there.includes(card)) refuse("That card is not in this Vault.");
  spend(sv, "other");
  there.splice(there.indexOf(card), 1);
  sv.found.push(card);
  sv.arranging = true;
  if (cardDef(card).vault) s.artifactsTaken++;
  log(s, `${sv.name} takes ${cardName(card)} from the ${z.vault} Vault.`);
}

// ---------------------------------------------------------------------------------------------------------------
// Make Noise, Reload (pp. 22, 35)

export function makeNoise(s: Shared, sv: Survivor): void {
  spend(sv, "other");
  noise(s, sv);
  log(s, `${sv.name} makes Noise.`);
}

export function reload(s: Shared, sv: Survivor): void {
  const held = inHand(sv).filter((c) => sv.empty.includes(c));
  if (!held.length) refuse("No empty reloadable weapon in Hand (p. 35).");
  spend(sv, "other");
  sv.empty = sv.empty.filter((c) => !held.includes(c));
  log(s, `${sv.name} reloads.`);
}

// ---------------------------------------------------------------------------------------------------------------
// Combat (pp. 32-35)

export interface AttackArgs {
  mode?: unknown;
  weapons?: unknown;
  zone?: unknown;
  order?: unknown;
  friendly?: unknown;
  substitute?: unknown;
  roll6?: unknown;
}

const RANGED_PRIORITY: ZType[][] = [["walker"], ["fatty", "abomination"], ["runner"], ["necromancer"]];
const FREE_CHOICE: ZType[] = ["necromancer", "abomination", "runner", "fatty", "walker"];

export function attack(s: Shared, sv: Survivor, a: AttackArgs, env: Env): void {
  const mode = a.mode;
  if (mode !== "melee" && mode !== "ranged" && mode !== "magic") refuse("A Combat Action is melee, ranged or magic.");
  const weapons = Array.isArray(a.weapons) ? (a.weapons as unknown[]) : [a.weapons];
  if (weapons.length < 1 || weapons.length > 2) refuse("One weapon, or two Dual ones.");
  const held = inHand(sv);
  for (const w of weapons) if (typeof w !== "string" || !held.includes(w)) refuse(`${sv.name} must hold the weapon in Hand (p. 17).`);
  const ws = weapons as string[];
  const defs = ws.map(cardDef);
  for (const d of defs) if (!d[mode]) refuse(`${d.name} has no ${mode} characteristics (p. 12).`);
  if (ws.length === 2) {
    const dual = defs[0].dual || (mode === "melee" && sv.skills.includes("swordmaster"));
    if (ws[0] === ws[1] || defs[0].name !== defs[1].name || !dual) refuse("Two weapons in one Action must be identical Dual weapons (p. 32).");
  }
  const stats = defs[0][mode]!.stats;
  let zone = sv.zone;
  let range = 0;
  if (mode !== "melee") {
    zone = Number(a.zone);
    const r = rangeTo(s, sv, zone);
    if (r === undefined) refuse("The target Zone must be in Line of Sight (p. 33).");
    range = r;
    const pointBlank = sv.skills.includes("point-blank") && r === 0;
    if (!pointBlank && (r < stats[0] || r > stats[1])) refuse(`Out of Range ${stats[0]}-${stats[1]} (p. 33).`);
    if (mode === "ranged") for (const w of ws) if (cardDef(w).reload && sv.empty.includes(w)) refuse(`${cardName(w)} must be reloaded first (p. 35).`);
  }
  spend(sv, mode);
  if (mode === "ranged") for (const w of ws) if (cardDef(w).reload) sv.empty.push(w);
  // Dice: each weapon's, Barbarian / Iron rain substitute the Zombies in the Zone for each weapon's Dice (pp. 52-53,
  // ZBP-13), +1 die Skills, the Dagger's bonus.
  const sub = a.substitute === true && sv.skills.includes(mode === "melee" ? "barbarian" : mode === "ranged" ? "iron-rain" : "-");
  let dice = 0;
  for (const w of ws) {
    let n = sub ? zombiesIn(s, zone) : cardDef(w)[mode]!.stats[2];
    if (sv.skills.includes(`plus1-die-${mode}`) || sv.skills.includes("plus1-die-combat")) n++;
    if (mode === "melee") {
      const others = ws.length === 2 ? ws.filter((x) => x !== w) : held.filter((x) => x !== w && cardDef(x).melee);
      if (others.some((x) => cardDef(x).daggerBonus)) n++;
    }
    dice += n;
  }
  const plus = sv.skills.includes(`plus1-roll-${mode}`) || sv.skills.includes("plus1-roll-combat") ? 1 : 0;
  const damage = stats[4] + (mode === "melee" && sv.skills.includes("plus1-damage-melee") ? 1 : 0);
  const order = (Array.isArray(a.order) ? a.order : []).filter((t): t is ZType => typeof t === "string");
  const friendly = a.friendly && typeof a.friendly === "object" ? (a.friendly as Record<string, number>) : {};
  const roll1: AttackRoll = {
    survivor: sv.id, mode, weapons: ws, zone, range, dice: roll(env, dice), accuracy: stats[3], damage, plus, order, friendly,
    roll6: a.roll6 !== false, noisy: defs[0][mode]!.noisy,
  };
  log(s, `${sv.name} attacks (${mode}, ${ws.map(cardName).join(" + ")}) ${zoneName(s, zone)}: ${roll1.dice.join(" ")}.`);
  const keyword = cardDef(ws[0]).keyword;
  const plenty = mode === "ranged" && keyword ? sv.backpack.find((c) => cardDef(c).kind === "ammo" && cardDef(c).keyword === keyword) : undefined;
  if (plenty && roll1.dice.some((d) => Math.min(6, d + plus) < roll1.accuracy)) {
    s.pending = { kind: "reroll", seat: sv.seat, survivor: sv.id, card: plenty, attack: roll1, prompt: `${sv.name} may re-roll all the dice with ${cardName(plenty)}.` };
    return;
  }
  finishAttack(s, roll1, env);
}

export function answerReroll(s: Shared, yes: boolean, env: Env): void {
  const p = s.pending;
  if (!p || p.kind !== "reroll") return;
  s.pending = null;
  const a = p.attack;
  if (yes) {
    a.dice = roll(env, a.dice.length);
    log(s, `Re-roll: ${a.dice.join(" ")}.`);
  }
  finishAttack(s, a, env);
}

function finishAttack(s: Shared, a: AttackRoll, env: Env): void {
  const sv = s.survivors.find((x) => x.id === a.survivor)!;
  let dice = a.dice;
  if (a.roll6 && sv.skills.includes("roll6-combat")) {
    let sixes = dice.filter((d) => d === 6).length; // natural sixes, before +1 to dice roll (ZBP-12)
    while (sixes > 0) {
      const more = roll(env, sixes);
      log(s, `Roll 6: +${sixes} di${sixes > 1 ? "ce" : "e"}: ${more.join(" ")}.`);
      dice = [...dice, ...more];
      sixes = more.filter((d) => d === 6).length;
    }
  }
  const hits = dice.filter((d) => Math.min(6, d + a.plus) >= a.accuracy).length;
  const misses = dice.length - hits;
  const free = a.mode === "melee" || (a.range === 0 && sv.skills.includes("point-blank"));
  const killed = assign(s, a.zone, hits, a.damage, a.order, free);
  let xp = 0;
  for (const t of killed) {
    removeZombie(s, a.zone, t);
    s.kills[t]++;
    xp += ZOMBIE_STATS[t].xp;
    if (t === "necromancer") {
      s.necromancer = null;
      necromancerKilled(s);
    }
  }
  if (killed.length) log(s, `${sv.name} kills ${killed.map((t) => zname(t)).join(", ")}.`);
  else log(s, `${sv.name} kills nothing (${hits} hit${hits === 1 ? "" : "s"}).`);
  if (a.noisy) noise(s, sv);
  sv.invisible = false;
  gainXp(s, sv, xp);
  // Friendly Fire: misses of a Ranged or Magic Action land on the other Survivors in the target Zone (p. 34).
  if (!free && misses > 0) {
    const allies = playing(s).filter((x) => x.zone === a.zone && x !== sv);
    if (allies.length) friendlyFire(s, allies, misses, a.damage, a.friendly, env);
  }
  if (killed.length && sv.skills.includes("hit-and-run") && sv.state === "playing") sv.free.push("hitrun");
}

/**
 * Assign hits to the Zombies of a Zone: by the Targeting Priority Order for Ranged and Magic (p. 34); in Melee (and at
 * Point-blank) the player divides them freely (p. 33): `order` first, then the most dangerous the hit can kill.
 */
export function assign(s: Shared, zone: number, hits: number, damage: number, order: ZType[], free = false): ZType[] {
  const left: Record<ZType, number> = { walker: 0, fatty: 0, runner: 0, abomination: 0, necromancer: 0 };
  for (const t of Object.keys(left) as ZType[]) left[t] = countOf(s, zone, t);
  const killed: ZType[] = [];
  const can = (t: ZType) => damage >= ZOMBIE_STATS[t].damage;
  for (let h = 0; h < hits; h++) {
    let t: ZType | undefined;
    if (free) {
      t = [...order, ...FREE_CHOICE].find((x) => left[x] > 0 && can(x));
      if (!t) break;
    } else {
      const level = RANGED_PRIORITY.find((l) => l.some((x) => left[x] > 0));
      if (!level) break;
      const options = level.filter((x) => left[x] > 0);
      // The shooter chooses between a Fatty and an Abomination: `order`, else the one this hit can kill.
      options.sort((x, y) => {
        const ox = order.indexOf(x);
        const oy = order.indexOf(y);
        if (ox !== oy) return (ox < 0 ? 99 : ox) - (oy < 0 ? 99 : oy);
        return Number(can(y)) - Number(can(x));
      });
      t = options[0];
      if (!can(t)) continue; // absorbed: the hit is lost on a target it cannot eliminate
    }
    left[t]--;
    killed.push(t);
  }
  return killed;
}

function friendlyFire(s: Shared, allies: Survivor[], misses: number, damage: number, wanted: Record<string, number>, env: Env): void {
  const share = new Map<Survivor, number>();
  let left = misses;
  for (const x of allies) {
    const n = Math.max(0, Math.min(left, Math.floor(Number(wanted[x.id] ?? 0))));
    if (n) share.set(x, n);
    left -= n;
  }
  for (let i = 0; left > 0; i++, left--) share.set(allies[i % allies.length], (share.get(allies[i % allies.length]) ?? 0) + 1);
  for (const [x, n] of share) {
    const armor = armorFor(x);
    let through = n;
    if (armor) {
      const dice = roll(env, n);
      through = n - dice.filter((d) => Math.min(6, d + armor.plus) >= armor.value).length;
      log(s, `${x.name} rolls Armor against Friendly Fire: ${dice.join(" ")}.`);
    }
    wound(s, x, through * damage, "Friendly Fire");
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Dragon Bile and Dragon Fire (p. 35)

export function throwBile(s: Shared, sv: Survivor, card: unknown, zone: unknown): void {
  const c = needCard(sv, card, ["bile"]);
  const z = Number(zone);
  const r = rangeTo(s, sv, z);
  if (r === undefined || r > 1) refuse("Dragon Bile goes at Range 0-1 (p. 35).");
  spend(sv, "other");
  removeCard(sv, c);
  discard(s, c);
  if (s.bile.length >= 4) s.bile.shift(); // all four tokens are out: one moves (p. 35)
  s.bile.push(z);
  log(s, `${sv.name} throws Dragon Bile into ${zoneName(s, z)}.`);
}

export function ignite(s: Shared, sv: Survivor, card: unknown, zone: unknown): void {
  const c = needCard(sv, card, ["torch"]);
  const z = Number(zone);
  const r = rangeTo(s, sv, z);
  if (r === undefined || r > 1) refuse("The Torch reaches Range 0-1 (p. 35).");
  if (!s.bile.includes(z)) refuse("No Dragon Bile in that Zone (p. 35).");
  spend(sv, "other");
  removeCard(sv, c);
  discard(s, c);
  s.bile.splice(s.bile.indexOf(z), 1);
  log(s, `${sv.name} sets the Dragon Bile in ${zoneName(s, z)} on fire: Dragon Fire!`);
  let xp = 0;
  for (const g of s.zombies.filter((x) => x.zone === z)) {
    s.kills[g.type] += g.n;
    xp += ZOMBIE_STATS[g.type].xp * g.n;
    log(s, `${g.n} ${zname(g.type, g.n)} burn.`);
    if (g.type === "necromancer") {
      s.necromancer = null;
      necromancerKilled(s);
    }
  }
  s.zombies = s.zombies.filter((x) => x.zone !== z);
  for (const x of playing(s)) if (x.zone === z) wound(s, x, 3, "Dragon Fire");
  gainXp(s, sv, xp);
  event(s, `fire:${z}`);
}

// ---------------------------------------------------------------------------------------------------------------
// Enchantments (p. 22)

export function enchant(s: Shared, sv: Survivor, card: unknown, args: Record<string, unknown>): void {
  const c = needCard(sv, card, ["enchantment"]);
  if (sv.cast.includes(c)) refuse(`${cardName(c)}: once per Turn (p. 22).`);
  const b = board(s);
  const seen = sight(b, s.doors, sv.zone);
  const id = cardDef(c).id;
  let apply: () => void;
  if (id === "healing" || id === "invisibility" || id === "speed") {
    const t = survivor(s, args.target);
    if (t.state !== "playing" || !seen.has(t.zone)) refuse("The target must be a Survivor in Line of Sight (p. 22).");
    if (id === "healing") {
      if (t.wounds === 0) refuse(`${t.name} has no Wound.`);
      apply = () => {
        t.wounds--;
        log(s, `${sv.name} heals ${t.name}.`);
      };
    } else if (id === "invisibility") {
      apply = () => {
        t.invisible = true;
        log(s, `${sv.name} makes ${t.name} invisible until the end of the Round.`);
      };
    } else {
      if (zombiesIn(s, t.zone) > 0) refuse("Speed: the target stands in a Zone without Zombies.");
      const path = args.path;
      if (!Array.isArray(path) || path.length < 1 || path.length > 2) refuse("Speed: a move of up to 2 Zones.");
      let at = t.zone;
      path.forEach((z, i) => {
        if (typeof z !== "number" || !openNeighbours(b, s.doors, at).includes(z)) refuse("Each step goes to a joined Zone.");
        if (i < path.length - 1 && zombiesIn(s, z) > 0) refuse("Entering a Zone with Zombies ends the move.");
        at = z;
      });
      apply = () => {
        t.zone = at;
        log(s, `${sv.name} speeds ${t.name} to ${zoneName(s, at)}.`);
      };
    }
  } else if (id === "repulse") {
    const from = Number(args.zone);
    const to = Number(args.to);
    if (!seen.has(from) || zombiesIn(s, from) === 0) refuse("Repulse: a Zone with Zombies in Line of Sight.");
    const dist = distances(b, sv.zone, (d) => s.doors[d]);
    if (!openNeighbours(b, s.doors, from).includes(to) || dist[to] !== dist[from] + 1) refuse("Repulse pushes them one Zone farther from the caster.");
    apply = () => {
      for (const g of s.zombies) if (g.zone === from) g.zone = to;
      merge(s);
      log(s, `${sv.name} repulses the Zombies into ${zoneName(s, to)}.`);
    };
  } else refuse("Unknown Enchantment.");
  spend(sv, "enchant");
  sv.cast.push(c);
  if (cardDef(c).noisy) noise(s, sv);
  apply();
}

function merge(s: Shared): void {
  const out: typeof s.zombies = [];
  for (const g of s.zombies) {
    const m = out.find((x) => x.zone === g.zone && x.type === g.type);
    if (m) m.n += g.n;
    else out.push({ ...g });
  }
  s.zombies = out;
}

// ---------------------------------------------------------------------------------------------------------------
// End of the Survivor's Turn; escape through the Exit (quests)

export function endTurn(s: Shared, sv: Survivor, escape: boolean): void {
  if (sv.found.length) refuse("Place or discard the cards found first.");
  if (escape) {
    const exit = questDef(s.quest).map.exit.map((e) => e.zone);
    if (!exit.includes(sv.zone)) refuse("Escape through the Exit Zone only.");
    if (zombiesIn(s, sv.zone) > 0) refuse("No escape while Zombies stand in the Exit Zone.");
  }
  sv.done = true;
  sv.free = [];
  if (escape) {
    sv.state = "escaped";
    log(s, `${sv.name} escapes.`);
  } else log(s, `${sv.name} ends the Turn.`);
  s.active = null;
}
