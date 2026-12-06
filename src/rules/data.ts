/**
 * The game's data, generated from the owner's TTS save and the hand tables in vendor/ (see vendor/extract_tts.py):
 * Equipment cards, Zombie cards, Survivors, quests and their maps. Typed access only; no rules here.
 */
import equipmentJson from "../data/equipment.json";
import questsJson from "../data/quests.json";
import spawnJson from "../data/spawn.json";
import survivorsJson from "../data/survivors.json";

export type ZType = "walker" | "runner" | "fatty" | "abomination" | "necromancer";
export const ZTYPES: ZType[] = ["walker", "fatty", "runner", "abomination", "necromancer"];
export type Level = "blue" | "yellow" | "orange" | "red";
export const LEVELS: Level[] = ["blue", "yellow", "orange", "red"];

/** [min range, max range, dice, accuracy, damage] */
export type Stats = [number, number, number, number, number];
export interface Attack { stats: Stats; noisy: boolean }

export interface CardDef {
  id: string;
  name: string;
  slot: "hand" | "body" | "backpack" | "none";
  kind: "weapon" | "spell" | "enchantment" | "armor" | "shield" | "food" | "ammo" | "ambush" | "bile" | "torch";
  count: number;
  deck: "deck" | "starting" | "vault";
  dual?: boolean;
  door?: { roll: number; noisy: boolean };
  melee?: Attack;
  ranged?: Attack;
  magic?: Attack;
  keyword?: "arrows" | "bolts";
  reload?: boolean;
  vault?: boolean;
  starting?: boolean;
  armor?: number;
  noisy?: boolean;
  daggerBonus?: boolean;
  text?: string;
  note?: string;
}

export interface SpawnLine { type: ZType; count: number }
export interface ZombieCard {
  n: number;
  kind: "spawn" | "extra" | "necromancer" | "double";
  lines?: (SpawnLine | null)[];
  type?: ZType;
}

export interface SurvivorDef {
  id: string;
  name: string;
  body: string;
  blue: string;
  yellow: string;
  orange: string[];
  red: string[];
}

export type Cell = [number, number];
export interface MapZone { kind: "street" | "building"; tile: string; cells: Cell[] }
export interface MapEdge { a: Cell; b: Cell; kind: "open" | "wall" | "door"; door?: number }
export interface MapDoor { r: number; c: number; dir: "E" | "S"; color: "neutral" | "blue" | "green"; open: boolean; zones: [number, number] }
export interface Placed { r: number; c: number; zone: number }
export interface QuestMap {
  rows: number;
  cols: number;
  tiles: { side: string; row: number; col: number; turns: number }[];
  doors: MapDoor[];
  vaultDoors: (Placed & { color: VaultColor })[];
  spawns: (Placed & { color: "red" | "green" })[];
  objectives: (Placed & { tile: string })[];
  exit: Placed[];
  start: Placed[];
  zombies: (Placed & { type: ZType })[];
  vaults: VaultColor[];
  grid: number[][];
  zones: MapZone[];
  edges: MapEdge[];
  named: Record<string, number>;
}
export type VaultColor = "yellow" | "violet";
export type ObjColor = "red" | "blue" | "green";

export type WinCondition =
  | { kind: "escape" }
  | { kind: "allObjectives" }
  | { kind: "kill"; type: ZType }
  | { kind: "objectiveOnTile"; tile: string }
  | { kind: "artifacts"; n: number }
  | { kind: "danger"; level: Level }
  | { kind: "food"; need: Record<string, number> }
  | { kind: "inVault"; color: VaultColor }
  | { kind: "spawnsIn"; zone: string }
  | { kind: "dragonFireIn"; zone: string };

export interface QuestDef {
  id: string;
  title: string;
  difficulty: string;
  survivors: string;
  objectives: string[];
  rules: string[];
  page: number;
  tutorial?: boolean;
  hidden?: ObjColor[];
  removeNecromancers?: boolean;
  abominationAsFatty?: boolean;
  locks?: Record<string, "blue" | "green" | "all">;
  inactiveSpawns?: Record<string, string>;
  vaults?: Partial<Record<VaultColor, number | string[]>>;
  setAside?: string[];
  onObjective?: Partial<Record<"blue" | "green" | "any", "necromancer" | "spawn" | "artifact" | "dragon-bile">>;
  exactSurvivors?: number;
  named?: Record<string, { tile: string; kind: string }>;
  win: WinCondition[][];
  map: QuestMap;
}

export const CARDS: CardDef[] = equipmentJson as CardDef[];
const byId = new Map(CARDS.map((c) => [c.id, c]));
export const ZOMBIE_CARDS: ZombieCard[] = spawnJson as ZombieCard[];
export const SURVIVORS: SurvivorDef[] = survivorsJson as SurvivorDef[];
export const QUESTS: QuestDef[] = questsJson as unknown as QuestDef[];

/** A card instance is "<card id>#<n>"; its definition is the card id's. */
export function cardDef(card: string): CardDef {
  const d = byId.get(card.split("#")[0]);
  if (!d) throw new Error(`No such card: ${card}`);
  return d;
}
export function isCard(card: unknown): card is string {
  return typeof card === "string" && byId.has(card.split("#")[0]);
}
export function cardName(card: string): string {
  return cardDef(card).name;
}
export function zombieCard(n: number): ZombieCard {
  const c = ZOMBIE_CARDS.find((z) => z.n === n);
  if (!c) throw new Error(`No such Zombie card: ${n}`);
  return c;
}
export function survivorDef(id: string): SurvivorDef {
  const d = SURVIVORS.find((s) => s.id === id);
  if (!d) throw new Error(`No such Survivor: ${id}`);
  return d;
}
export function questDef(id: string): QuestDef {
  const q = QUESTS.find((x) => x.id === id);
  if (!q) throw new Error(`No such quest: ${id}`);
  return q;
}

/** The Zombie miniatures in the box (rulebook p. 3): 35 Walkers, 14 Fatties, 14 Runners, 1 Abomination, 1 Necromancer. */
export const MINIATURES: Record<ZType, number> = { walker: 35, fatty: 14, runner: 14, abomination: 1, necromancer: 1 };
/** Minimum Damage to destroy and experience (p. 34). */
export const ZOMBIE_STATS: Record<ZType, { damage: number; xp: number }> = {
  walker: { damage: 1, xp: 1 },
  fatty: { damage: 2, xp: 1 },
  runner: { damage: 1, xp: 1 },
  abomination: { damage: 3, xp: 5 },
  necromancer: { damage: 1, xp: 1 },
};
export const ZNAME: Record<ZType, string> = { walker: "Walker", fatty: "Fatty", runner: "Runner", abomination: "Abomination", necromancer: "Necromancer" };

/** Danger Level by experience (p. 16): Yellow at 7, Orange at 19, Red at 43. */
export function levelOf(xp: number): Level {
  return xp >= 43 ? "red" : xp >= 19 ? "orange" : xp >= 7 ? "yellow" : "blue";
}
