/** The game's state (`Shared`): everything every seat shares, hidden parts included (server.ts hides them). */
import type { ObjColor, VaultColor, ZType } from "./data";

export type Seat = number;

export interface Survivor {
  id: string;
  name: string;
  seat: Seat;
  zone: number;
  xp: number;
  wounds: number;
  /** Card instances ("axe#2"); null for an empty slot. */
  hands: [string | null, string | null];
  body: string | null;
  backpack: string[];
  skills: string[];
  state: "playing" | "escaped" | "dead";
  /** This Round: has he had his Turn, Actions spent, free Actions left, Search done. */
  done: boolean;
  actions: number;
  free: string[];
  searched: boolean;
  /** Enchantment cards already cast this Turn ("Once per Turn"). */
  cast: string[];
  /** Reloadable weapons fired and not reloaded (p. 35). */
  empty: string[];
  /** Invisibility: the effects of Rotten until the end of the Round. */
  invisible: boolean;
  /** Free reorganisation open (after a Search or a Vault artifact, p. 19), and the cards found, not yet placed. */
  arranging: boolean;
  found: string[];
}

export interface SpawnToken { zone: number; color: "red" | "green" | "necromancer"; active: boolean }
export interface Objective { zone: number; color: ObjColor; taken: boolean; tile: string }
export interface ZombieGroup { zone: number; type: ZType; n: number }

/** Work the Zombies still have to do; run in order until a decision is needed (engine/zombies.ts). */
export type Task =
  | { k: "activate"; types: ZType[] | null; why: string }
  | { k: "attack"; types: ZType[] | null }
  | { k: "move"; types: ZType[] | null; skip?: number[] }
  | { k: "wounds"; zone: number; n: number; abomination: number }
  | { k: "hurt"; survivor: string; n: number; abomination: number }
  | { k: "spawnStep" }
  | { k: "spawn"; zones: number[]; index: number; cards: number; building: boolean; extra: boolean }
  | { k: "skill"; survivor: string; options: string[] }
  | { k: "removeSpawn" }
  | { k: "endPhase" };

export type Pending =
  | { kind: "wounds"; seat: Seat; zone: number; n: number; abomination: number; prompt: string }
  | { kind: "armorReroll"; seat: Seat; survivor: string; dice: number[]; value: number; wounds: number; abomination: number; prompt: string }
  | { kind: "skill"; seat: Seat; survivor: string; options: string[]; prompt: string }
  | { kind: "removeSpawn"; seat: Seat; prompt: string }
  | { kind: "reroll"; seat: Seat; survivor: string; card: string; prompt: string; attack: AttackRoll };

/** A Combat Action rolled and waiting on a re-roll decision (Plenty Of Arrows / Bolts). */
export interface AttackRoll {
  survivor: string;
  mode: "melee" | "ranged" | "magic";
  weapons: string[];
  zone: number;
  range: number;
  dice: number[];
  accuracy: number;
  damage: number;
  plus: number;
  order: ZType[];
  friendly: Record<string, number>;
  roll6: boolean;
  noisy: boolean;
}

export interface Shared {
  v: 1;
  quest: string;
  seats: { name: string }[];
  round: number;
  phase: "players" | "zombies" | "over";
  first: Seat;
  turn: Seat;
  /** The Survivor taking his Turn, once he has started. */
  active: string | null;
  survivors: Survivor[];
  zombies: ZombieGroup[];
  /** Zone of the Necromancer's entry (his Necromancer Spawn token), while he is on the board. */
  necromancer: { entry: number } | null;
  spawns: SpawnToken[];
  noise: number[];
  bile: number[];
  doors: boolean[];
  /** Buildings already revealed (spawned in, or open from the start). */
  revealed: boolean[];
  objectives: Objective[];
  vaults: Record<VaultColor, string[]>;
  equipment: string[];
  equipmentDiscard: string[];
  zombieDeck: number[];
  zombieDiscard: number[];
  /** Vault artifacts and other Vault cards still out of the decks (Q10's blue Objective draws from them). */
  artifacts: string[];
  kills: Record<ZType, number>;
  artifactsTaken: number;
  /** The quest's win stages reached; flags for event conditions met during the current stage. */
  stage: number;
  events: string[];
  tasks: Task[];
  pending: Pending | null;
  log: string[];
  result: { won: boolean; why: string } | null;
}

