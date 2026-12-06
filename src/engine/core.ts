/** Shared helpers of the engine: refusals, the log, dice, decks, Survivors' equipment and experience. */
import { cardDef, cardName, levelOf, LEVELS, MINIATURES, survivorDef, ZNAME, type Level, type ZType } from "../rules/data";
import { boardFor, type Board } from "../rules/map";
import { shuffled, type Random } from "../rules/random";
import type { Shared, Survivor } from "../rules/state";

export class Refusal extends Error {}
export function refuse(message: string): never {
  throw new Refusal(message);
}

export interface Env {
  random: Random;
  rolled: boolean;
}

export function log(s: Shared, line: string): void {
  s.log.push(line);
}

export function d6(env: Env): number {
  env.rolled = true;
  const r = env.random();
  return Math.min(6, Math.max(1, 1 + Math.floor((Number.isFinite(r) ? r : 0) * 6)));
}
export function roll(env: Env, n: number): number[] {
  return Array.from({ length: Math.max(0, n) }, () => d6(env));
}

export function board(s: Shared): Board {
  return boardFor(s.quest);
}

export function survivor(s: Shared, id: unknown): Survivor {
  const sv = s.survivors.find((x) => x.id === id);
  if (!sv) refuse(`No such Survivor: ${String(id)}.`);
  return sv;
}
export function playing(s: Shared): Survivor[] {
  return s.survivors.filter((x) => x.state === "playing");
}
/** Survivors the Zombies see and attack in a Zone (Invisibility: as Rotten, p. 54). */
export function targets(s: Shared, zone: number): Survivor[] {
  return playing(s).filter((x) => x.zone === zone && !x.invisible);
}

/** The Danger Level of the most experienced Survivor still in the game (p. 25). */
export function danger(s: Shared): Level {
  let best = 0;
  for (const x of playing(s)) best = Math.max(best, LEVELS.indexOf(levelOf(x.xp)));
  return LEVELS[best];
}

export function zombiesIn(s: Shared, zone: number, types?: ZType[] | null): number {
  return s.zombies.filter((g) => g.zone === zone && (!types || types.includes(g.type))).reduce((n, g) => n + g.n, 0);
}
export function countOf(s: Shared, zone: number, type: ZType): number {
  return s.zombies.filter((g) => g.zone === zone && g.type === type).reduce((n, g) => n + g.n, 0);
}
export function onBoard(s: Shared, type: ZType): number {
  return s.zombies.filter((g) => g.type === type).reduce((n, g) => n + g.n, 0);
}
export function addZombies(s: Shared, zone: number, type: ZType, n: number): void {
  if (n <= 0) return;
  const g = s.zombies.find((x) => x.zone === zone && x.type === type);
  if (g) g.n += n;
  else s.zombies.push({ zone, type, n });
}
export function removeZombie(s: Shared, zone: number, type: ZType, n = 1): void {
  const g = s.zombies.find((x) => x.zone === zone && x.type === type);
  if (!g || g.n < n) throw new Error(`No ${type} to remove in Zone ${zone}`);
  g.n -= n;
  if (g.n === 0) s.zombies.splice(s.zombies.indexOf(g), 1);
}
/** Miniatures still in the box (p. 28). */
export function available(s: Shared, type: ZType): number {
  return MINIATURES[type] - onBoard(s, type);
}

/** Noise in a Zone: Noise tokens and every Survivor's miniature (p. 15), Invisible ones excepted. */
export function noiseAt(s: Shared, zone: number): number {
  return s.noise[zone] + targets(s, zone).length;
}

export function zoneName(s: Shared, zone: number): string {
  const b = board(s);
  const z = b.zones[zone];
  if (!z) return `Zone ${zone}`;
  if (z.kind === "vault") return `the ${z.vault} Vault`;
  const [r, c] = z.cells[0];
  return `${z.kind === "street" ? "street" : "building"} ${String.fromCharCode(65 + c)}${r + 1}`;
}

export function zname(type: ZType, n = 1): string {
  if (n === 1) return ZNAME[type];
  return type === "fatty" ? "Fatties" : `${ZNAME[type]}s`;
}

// ---------------------------------------------------------------------------------------------------------------
// Decks

export function drawEquipment(s: Shared, env: Env): string | null {
  if (!s.equipment.length) {
    // Reshuffle the discards, Vault cards excepted (p. 19).
    const back = s.equipmentDiscard.filter((c) => !cardDef(c).vault);
    s.equipmentDiscard = s.equipmentDiscard.filter((c) => cardDef(c).vault);
    s.equipment = shuffled(back, env.random);
    if (s.equipment.length) log(s, "The Equipment deck is reshuffled.");
  }
  return s.equipment.shift() ?? null;
}
export function drawZombie(s: Shared, env: Env): number | null {
  if (!s.zombieDeck.length) {
    s.zombieDeck = shuffled(s.zombieDiscard, env.random);
    s.zombieDiscard = [];
    if (s.zombieDeck.length) log(s, "The Zombie deck is reshuffled.");
  }
  const n = s.zombieDeck.shift();
  if (n === undefined) return null;
  s.zombieDiscard.push(n);
  return n;
}
export function discard(s: Shared, card: string): void {
  s.equipmentDiscard.push(card);
}

// ---------------------------------------------------------------------------------------------------------------
// Equipment

export function inventory(sv: Survivor): string[] {
  return [...sv.hands.filter((c): c is string => c !== null), ...(sv.body ? [sv.body] : []), ...sv.backpack];
}
/** The card the Survivor's Body slot may hold instead of an armour counts as equipped in Hand (p. 17). */
export function bodyInHand(sv: Survivor): string | null {
  return sv.body && cardDef(sv.body).id.split("-start")[0] === survivorDef(sv.id).body && cardDef(sv.body).slot === "hand" ? sv.body : null;
}
/** Cards equipped in Hand: the Hands, the Body card listed on the ID card, and with Spellbook every spell carried. */
export function inHand(sv: Survivor): string[] {
  const out = sv.hands.filter((c): c is string => c !== null);
  const b = bodyInHand(sv);
  if (b) out.push(b);
  if (sv.skills.includes("spellbook")) for (const c of sv.backpack) if (["spell", "enchantment"].includes(cardDef(c).kind)) out.push(c);
  return out;
}
export function armorWorn(sv: Survivor): number | null {
  if (!sv.body) return null;
  const d = cardDef(sv.body);
  return d.kind === "armor" ? d.armor! : null;
}
export function removeCard(sv: Survivor, card: string): void {
  if (sv.hands[0] === card) sv.hands[0] = null;
  else if (sv.hands[1] === card) sv.hands[1] = null;
  else if (sv.body === card) sv.body = null;
  else {
    const i = sv.backpack.indexOf(card);
    if (i < 0) refuse(`${sv.name} does not carry ${cardName(card)}.`);
    sv.backpack.splice(i, 1);
  }
  sv.empty = sv.empty.filter((c) => c !== card);
}

export interface Layout { hands: [string | null, string | null]; body: string | null; backpack: string[] }

/** Check an inventory layout against the slots (p. 17): Hand cards in Hands, Body cards (or the listed card) on the Body, up to five in the Backpack. */
export function checkLayout(sv: Survivor, l: unknown): Layout {
  if (!l || typeof l !== "object") refuse("An inventory layout is { hands: [a, b], body, backpack: [...] }.");
  const o = l as Record<string, unknown>;
  const hands = Array.isArray(o.hands) ? o.hands : [null, null];
  if (hands.length !== 2) refuse("Two Hand slots (p. 17).");
  const h: [string | null, string | null] = [hands[0] ?? null, hands[1] ?? null] as [string | null, string | null];
  const body = (o.body ?? null) as string | null;
  const backpack = (Array.isArray(o.backpack) ? o.backpack : []) as string[];
  for (const c of [...h, body, ...backpack]) if (c !== null && typeof c !== "string") refuse("Cards are named by their instance id.");
  if (backpack.length > 5) refuse("Up to five cards fit in the Backpack (p. 17).");
  for (const c of h) if (c && cardDef(c).slot !== "hand") refuse(`${cardName(c)} has no Hand symbol: it cannot be held in Hand (p. 17).`);
  if (body) {
    const d = cardDef(body);
    const listed = d.id.split("-start")[0] === survivorDef(sv.id).body;
    if (d.slot !== "body" && !listed) refuse(`${d.name} cannot go on ${sv.name}'s Body slot (p. 17).`);
  }
  for (const c of backpack) if (cardDef(c).slot === "none") refuse(`${cardName(c)} cannot be kept.`);
  const all = [...h, body, ...backpack].filter((c): c is string => c !== null);
  if (new Set(all).size !== all.length) refuse("A card can only be in one slot.");
  return { hands: h, body, backpack };
}
export function applyLayout(sv: Survivor, l: Layout): void {
  sv.hands = l.hands;
  sv.body = l.body;
  sv.backpack = l.backpack;
}

// ---------------------------------------------------------------------------------------------------------------
// Experience, Danger Level, Skills (p. 16)

/** Free Actions a Skill gives each Turn. */
const FREE: Record<string, string> = {
  "plus1-free-move": "move",
  "plus1-free-melee": "melee",
  "plus1-free-magic": "magic",
  "plus1-free-ranged": "ranged",
  "plus1-free-combat": "combat",
  spellcaster: "spell",
};
export function freeActions(skills: string[]): string[] {
  return skills.map((k) => FREE[k]).filter((x): x is string => Boolean(x));
}
export function actionLimit(sv: Survivor): number {
  return 3 + (sv.skills.includes("plus1-action") ? 1 : 0);
}

export function gainSkill(s: Shared, sv: Survivor, skill: string): void {
  sv.skills.push(skill);
  const f = FREE[skill];
  if (f) sv.free.push(f); // usable the Turn it is gained (p. 51)
  log(s, `${sv.name} gains ${skillName(skill)}.`);
}

export function gainXp(s: Shared, sv: Survivor, n: number): void {
  if (n <= 0 || sv.state === "dead") return;
  const before = levelOf(sv.xp);
  sv.xp += n;
  const after = levelOf(sv.xp);
  if (before === after) return;
  const def = survivorDef(sv.id);
  for (let i = LEVELS.indexOf(before) + 1; i <= LEVELS.indexOf(after); i++) {
    const lv = LEVELS[i];
    log(s, `${sv.name} reaches the ${lv[0].toUpperCase() + lv.slice(1)} Danger Level.`);
    if (lv === "yellow") gainSkill(s, sv, def.yellow);
    else {
      const options = (lv === "orange" ? def.orange : def.red).filter((k) => !sv.skills.includes(k));
      if (options.length === 1) gainSkill(s, sv, options[0]);
      else if (options.length) s.tasks.unshift({ k: "skill", survivor: sv.id, options });
    }
  }
}

export const SKILL_NAMES: Record<string, string> = {
  "plus1-action": "+1 Action",
  "bloodlust-melee": "Bloodlust: Melee",
  spellcaster: "Spellcaster",
  "plus1-die-melee": "+1 die: Melee",
  "plus1-die-magic": "+1 die: Magic",
  "plus1-die-ranged": "+1 die: Ranged",
  "plus1-die-combat": "+1 die: Combat",
  "plus1-free-move": "+1 free Move Action",
  "plus1-free-melee": "+1 free Melee Action",
  "plus1-free-magic": "+1 free Magic Action",
  "plus1-free-ranged": "+1 free Ranged Action",
  "plus1-free-combat": "+1 free Combat Action",
  "plus1-roll-melee": "+1 to dice roll: Melee",
  "plus1-roll-ranged": "+1 to dice roll: Ranged",
  "plus1-roll-combat": "+1 to dice roll: Combat",
  "plus1-damage-melee": "+1 Damage: Melee",
  "roll6-combat": "Roll 6: +1 die Combat",
  "iron-hide": "Iron hide",
  "iron-rain": "Iron rain",
  barbarian: "Barbarian",
  "hit-and-run": "Hit & run",
  "point-blank": "Point-blank",
  slippery: "Slippery",
  spellbook: "Spellbook",
  swordmaster: "Swordmaster",
};
export function skillName(k: string): string {
  return SKILL_NAMES[k] ?? k;
}

/** Wounds a Survivor (3 eliminate him, p. 23); his Equipment is discarded. */
export function wound(s: Shared, sv: Survivor, n: number, why: string): void {
  if (n <= 0 || sv.state !== "playing") return;
  sv.wounds += n;
  log(s, `${sv.name} takes ${n} Wound${n > 1 ? "s" : ""} (${why}).`);
  if (sv.wounds >= 3) {
    sv.wounds = 3;
    sv.state = "dead";
    for (const c of inventory(sv)) discard(s, c);
    sv.hands = [null, null];
    sv.body = null;
    sv.backpack = [];
    sv.empty = [];
    log(s, `${sv.name} is eliminated.`);
    if (s.active === sv.id) s.active = null;
  }
}

export { MINIATURES };
