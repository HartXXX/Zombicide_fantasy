/**
 * The command layer: every change to a game is `runCommand(shared, local, command, { random })`.
 *
 * Every command checks phase, seat and state itself (online, any command can be sent by hand). Dice and shuffles are
 * inputs (`random`, numbers in [0, 1)); nothing else is random. A refused command returns the state unchanged with
 * `error` set, a sentence naming the rule (rulebook page) or the quest.
 *
 * Commands (args.seat is the sender; server.ts fills it in; `survivor` is a Survivor's id):
 *   move { survivor, to }                          Move (p. 19)
 *   bloodlust { survivor, path }                   Bloodlust: Melee (p. 52), then a free Melee Action
 *   search { survivor }                            Search (p. 19); the cards found wait in `found`
 *   arrange { survivor, layout }                   Reorganise (p. 20), free after a Search or a card taken
 *   trade { survivor, other, layout, otherLayout } Trade (p. 20)
 *   discard { survivor, card }                     Discard, any time (p. 17)
 *   eat { survivor, card }                         Food: discard for 1 experience
 *   open { survivor, door, weapon, order? }        Open a door (p. 19); `order`: the building's Zones for its spawn
 *   attack { survivor, mode, weapons, zone?, order?, friendly?, substitute?, roll6? }   Melee/Ranged/Magic (pp. 32-35)
 *   reload { survivor }                            Reload (p. 35)
 *   bile { survivor, card, zone }                  Throw Dragon Bile (p. 35)
 *   ignite { survivor, card, zone }                Torch a Dragon Bile: Dragon Fire (p. 35)
 *   enchant { survivor, card, target?, path?, zone?, to? }   Enchantment (p. 22)
 *   take { survivor }                              Take an Objective (p. 22)
 *   artifact { survivor, card }                    Take a Vault card (p. 36)
 *   noise { survivor }                             Make some Noise (p. 22)
 *   end { survivor, escape? }                      End (or Do nothing, p. 22); escape through the Exit
 *   wounds { alloc, abom? }                        Share the Zombies' Wounds in a Zone (p. 23)
 *   shield { yes }                                 Re-roll Armor with a Shield (p. 23)
 *   reroll { yes }                                 Re-roll with Plenty Of Arrows / Bolts
 *   skill { skill }                                Choose the Orange or Red Skill (p. 16)
 *   removeSpawn { spawn }                          The Necromancer killed: remove a Spawn Zone (p. 30)
 *   select { zone?, survivor? }                    The sender's screen selection (Local only)
 */
import { CARDS, questDef, survivorDef, SURVIVORS, ZOMBIE_CARDS, type VaultColor } from "../rules/data";
import { boardFor } from "../rules/map";
import { shuffled, type Random } from "../rules/random";
import type { Seat, Shared, Survivor } from "../rules/state";
import * as A from "./actions";
import { freeActions, gainSkill, log, refuse, Refusal, survivor as find, type Env } from "./core";
import { checkEnd } from "./quest";
import { advanceTurn, armorReroll, drain, removeSpawn, sortSpawns, takeWounds } from "./zombies";

export type { Shared } from "../rules/state";
export type Command = { type: string; args?: Record<string, unknown> };
export type Local = { zone: number | null; survivor: string | null };
export type Outcome = { shared: Shared; local: Local; error?: string; rolled?: boolean };

export interface NewGameOptions {
  quest: string;
  /** Players (seats), 1 to 6; each plays one or more Survivors (Setup 4). */
  seats?: number;
  names?: string[];
  /** The Survivors, by id (default: all six). */
  survivors?: string[];
  /** The seat of each Survivor (default: dealt in turn). */
  owners?: Seat[];
  /** Starting Equipment as the team decides (Setup 7); by default a fixed deal. */
  starting?: Record<string, string[]>;
}

const STARTING = ["hammer-start", "mana-blast-start", "short-bow-start", "short-sword-start", "short-sword-start", "short-sword-start"];

function instances(): { deck: string[]; starting: string[]; vault: string[] } {
  const out = { deck: [] as string[], starting: [] as string[], vault: [] as string[] };
  for (const c of CARDS) for (let i = 1; i <= c.count; i++) out[c.deck].push(`${c.id}#${i}`);
  return out;
}

/** A new game, set up as the quest says (Setup pp. 6-7, and the quest's page). */
export function newGame(opts: NewGameOptions, random: Random): Shared {
  const q = questDef(opts.quest);
  const b = boardFor(q.id);
  const ids = opts.survivors ?? SURVIVORS.map((x) => x.id);
  if (!ids.length || ids.length > 6 || new Set(ids).size !== ids.length) throw new Error("Choose 1 to 6 different Survivors.");
  ids.forEach((id) => survivorDef(id));
  if (q.exactSurvivors && ids.length !== q.exactSurvivors) throw new Error(`${q.title} is played with ${q.exactSurvivors} Survivors.`);
  const seats = opts.seats ?? 1;
  if (!Number.isInteger(seats) || seats < 1 || seats > ids.length) throw new Error("1 seat per Survivor at most.");
  const owners = opts.owners ?? ids.map((_, i) => i % seats);
  const start = q.map.start[0].zone;
  const cards = instances();
  const aside = new Set(q.setAside ?? []);
  const pool = cards.deck.filter((c) => aside.has(c.split("#")[0]));
  const deck = shuffled(cards.deck.filter((c) => !aside.has(c.split("#")[0])), random);
  let artifacts = shuffled(cards.vault, random);
  const vaults: Record<VaultColor, string[]> = { yellow: [], violet: [] };
  for (const [color, what] of Object.entries(q.vaults ?? {}) as [VaultColor, number | string[]][]) {
    if (typeof what === "number") {
      vaults[color] = artifacts.slice(0, what);
      artifacts = artifacts.slice(what);
    } else
      for (const id of what) {
        const i = pool.findIndex((c) => c.startsWith(`${id}#`));
        if (i >= 0) vaults[color].push(pool.splice(i, 1)[0]);
      }
  }
  // Objectives: the coloured ones at random among the red, face down.
  const objectives = q.map.objectives.map((o) => ({ zone: o.zone, tile: o.tile, color: "red" as "red" | "blue" | "green", taken: false }));
  const order = shuffled(objectives.map((_, i) => i), random);
  (q.hidden ?? []).forEach((color, k) => {
    if (order[k] !== undefined) objectives[order[k]].color = color;
  });
  // Buildings open at the start are never spawned in (p. 20).
  const revealed = b.buildings.map((rooms) => b.doors.some((d) => d.open && !d.vault && d.zones.some((z) => rooms.includes(z))));
  const survivors: Survivor[] = ids.map((id, i) => {
    const def = survivorDef(id);
    return {
      id, name: def.name, seat: owners[i], zone: start, xp: 0, wounds: 0, hands: [null, null], body: null, backpack: [],
      skills: [def.blue], state: "playing", done: false, actions: 0, free: freeActions([def.blue]), searched: false, cast: [],
      empty: [], invisible: false, arranging: false, found: [],
    };
  });
  // Starting Equipment (Setup 6-7): each Survivor at least one card.
  const deal: Record<string, string[]> = opts.starting ?? defaultDeal(ids);
  const startCards = cards.starting.slice();
  for (const sv of survivors) {
    for (const id of deal[sv.id] ?? []) {
      const i = startCards.findIndex((c) => c.startsWith(`${id}#`));
      if (i < 0) throw new Error(`No Starting Equipment card ${id} left.`);
      const c = startCards.splice(i, 1)[0];
      if (sv.hands[0] === null) sv.hands[0] = c;
      else if (sv.hands[1] === null) sv.hands[1] = c;
      else sv.backpack.push(c);
    }
    if (!sv.hands[0]) throw new Error(`${sv.name} starts with at least one card (Setup 7).`);
  }
  const s: Shared = {
    v: 1,
    quest: q.id,
    seats: Array.from({ length: seats }, (_, i) => ({ name: opts.names?.[i] ?? `Player ${i + 1}` })),
    round: 1,
    phase: "players",
    first: 0,
    turn: 0,
    active: null,
    survivors,
    zombies: [],
    necromancer: null,
    spawns: q.map.spawns.map((t) => ({ zone: t.zone, color: t.color, active: !q.inactiveSpawns?.[t.color] })),
    noise: b.zones.map(() => 0),
    bile: [],
    doors: b.doors.map((d) => d.open),
    revealed,
    objectives,
    vaults,
    equipment: deck,
    equipmentDiscard: startCards,
    zombieDeck: shuffled(ZOMBIE_CARDS.filter((c) => !(q.removeNecromancers && c.kind === "necromancer")).map((c) => c.n), random),
    zombieDiscard: [],
    artifacts,
    kills: { walker: 0, fatty: 0, runner: 0, abomination: 0, necromancer: 0 },
    artifactsTaken: 0,
    stage: 0,
    events: [],
    tasks: [],
    pending: null,
    log: [`${q.title} (${q.difficulty}). ${q.objectives.join(" ")}`],
    result: null,
  };
  for (const z of q.map.zombies) {
    const g = s.zombies.find((x) => x.zone === z.zone && x.type === z.type);
    if (g) g.n++;
    else s.zombies.push({ zone: z.zone, type: z.type, n: 1 });
  }
  sortSpawns(s);
  return s;
}

/** The default Starting Equipment: Mana Blast to Baldric, Short Bow to Silas, Hammer to Samson, Short Swords to the others. */
export function defaultDeal(ids: string[]): Record<string, string[]> {
  const deal: Record<string, string[]> = Object.fromEntries(ids.map((id) => [id, [] as string[]]));
  const left = STARTING.slice();
  const give = (id: string, card: string) => {
    deal[id].push(card);
    left.splice(left.indexOf(card), 1);
  };
  if (ids.includes("baldric")) give("baldric", "mana-blast-start");
  if (ids.includes("silas")) give("silas", "short-bow-start");
  if (ids.includes("samson")) give("samson", "hammer-start");
  for (const id of ids) if (!deal[id].length) give(id, left.find((c) => c === "short-sword-start") ?? left[0]);
  let i = 0;
  while (left.length) give(ids[i++ % ids.length], left[0]);
  return deal;
}

/** The seats the game waits on now. */
export function waitingFor(s: Shared): Seat[] {
  if (s.phase === "over") return [];
  if (s.pending) return [s.pending.seat];
  if (s.phase === "players") return [s.turn];
  return [];
}

const ACTIONS = new Set(["move", "bloodlust", "search", "arrange", "trade", "open", "attack", "reload", "bile", "ignite", "enchant", "take", "artifact", "noise", "end"]);

export function runCommand(shared: Shared, local: Local, command: Command, opts: { random: Random }): Outcome {
  if (command.type === "select") {
    const a = command.args ?? {};
    return { shared, local: { zone: typeof a.zone === "number" ? a.zone : null, survivor: typeof a.survivor === "string" ? a.survivor : null } };
  }
  const s = structuredClone(shared);
  const env: Env = { random: opts.random, rolled: false };
  try {
    run(s, command, env);
    drain(s, env);
    if (s.phase === "players" && !s.pending && !s.tasks.length && !s.result) {
      if (!s.active && !s.survivors.some((x) => x.seat === s.turn && x.state === "playing" && !x.done)) advanceTurn(s);
      drain(s, env);
    }
    checkEnd(s);
  } catch (e) {
    if (e instanceof Refusal) return { shared, local, error: e.message };
    throw e;
  }
  return { shared: s, local, rolled: env.rolled };
}

function run(s: Shared, c: Command, env: Env): void {
  const a = c.args ?? {};
  const seat = Number(a.seat ?? 0);
  if (s.phase === "over") refuse("The game is over.");
  const p = s.pending;
  if (p) {
    if (p.seat !== seat) refuse(`Waiting for ${s.seats[p.seat].name}: ${p.prompt}`);
    return answer(s, c, env);
  }
  if (c.type === "discard" || c.type === "eat") {
    const sv = find(s, a.survivor);
    if (sv.seat !== seat || sv.state !== "playing") refuse("A player discards only from the Survivors of the seat.");
    return c.type === "discard" ? A.discardCard(s, sv, a.card) : A.eat(s, sv, a.card);
  }
  if (!ACTIONS.has(c.type)) refuse(`Unknown command: ${c.type}.`);
  if (s.phase !== "players" || s.tasks.length) refuse("Not in the Players' Phase.");
  if (s.turn !== seat) refuse(`It is ${s.seats[s.turn].name}'s Turn.`);
  const sv = find(s, a.survivor);
  if (sv.seat !== seat) refuse(`${sv.name} is not this player's Survivor.`);
  if (sv.state !== "playing") refuse(`${sv.name} is out of the game.`);
  if (sv.done) refuse(`${sv.name} has had a Turn this Round.`);
  if (s.active && s.active !== sv.id) refuse(`${find(s, s.active).name} is taking a Turn: end it first (p. 19).`);
  if (sv.found.length && c.type !== "arrange" && c.type !== "end") refuse("Place or discard the cards found first (p. 19).");
  s.active = sv.id;
  switch (c.type) {
    case "move": return A.move(s, sv, a.to);
    case "bloodlust": return A.bloodlust(s, sv, a.path);
    case "search": return A.search(s, sv, env);
    case "arrange": return A.arrange(s, sv, a.layout);
    case "trade": return A.trade(s, sv, a.other, a.layout, a.otherLayout);
    case "open": return A.openDoor(s, sv, a.door, a.weapon, a.order, env);
    case "attack": return A.attack(s, sv, a, env);
    case "reload": return A.reload(s, sv);
    case "bile": return A.throwBile(s, sv, a.card, a.zone);
    case "ignite": return A.ignite(s, sv, a.card, a.zone);
    case "enchant": return A.enchant(s, sv, a.card, a);
    case "take": return A.takeObjective(s, sv, env);
    case "artifact": return A.takeArtifact(s, sv, a.card);
    case "noise": return A.makeNoise(s, sv);
    case "end": {
      A.endTurn(s, sv, a.escape === true);
      advanceTurn(s);
      return;
    }
  }
}

function answer(s: Shared, c: Command, env: Env): void {
  const p = s.pending!;
  const a = c.args ?? {};
  switch (p.kind) {
    case "wounds": {
      if (c.type !== "wounds") refuse(p.prompt);
      const here = s.survivors.filter((x) => x.state === "playing" && x.zone === p.zone && !x.invisible);
      const alloc = (a.alloc ?? {}) as Record<string, number>;
      const abom = (a.abom ?? {}) as Record<string, number>;
      const sum = (m: Record<string, number>) => Object.values(m).reduce((t, n) => t + Number(n), 0);
      for (const m of [alloc, abom])
        for (const [id, n] of Object.entries(m)) {
          if (!here.some((x) => x.id === id)) refuse("Wounds go to Survivors in the Zone (p. 23).");
          if (!Number.isInteger(n) || n < 0) refuse("Whole numbers of Wounds.");
        }
      if (sum(alloc) !== p.n || sum(abom) !== p.abomination) refuse(`Share exactly ${p.n} Wound${p.n === 1 ? "" : "s"}${p.abomination ? ` and ${p.abomination} from the Abomination` : ""}.`);
      s.pending = null;
      // Each Survivor's Wounds, with his Armor rolls; a Shield re-roll may pause the rest.
      const rest = here.filter((x) => (alloc[x.id] ?? 0) + (abom[x.id] ?? 0) > 0);
      const queue = rest.map((x) => ({ x, n: alloc[x.id] ?? 0, ab: abom[x.id] ?? 0 }));
      for (let i = 0; i < queue.length; i++) {
        const { x, n, ab } = queue[i];
        takeWounds(s, x, n, ab, env);
        if (s.pending) {
          // Continue the others after the re-roll decision.
          for (const later of queue.slice(i + 1).reverse()) s.tasks.unshift({ k: "hurt", survivor: later.x.id, n: later.n, abomination: later.ab });
          break;
        }
      }
      return;
    }
    case "armorReroll":
      if (c.type !== "shield") refuse(p.prompt);
      return armorReroll(s, a.yes === true, env);
    case "reroll":
      if (c.type !== "reroll") refuse(p.prompt);
      return A.answerReroll(s, a.yes === true, env);
    case "skill": {
      if (c.type !== "skill" || typeof a.skill !== "string" || !p.options.includes(a.skill)) refuse(p.prompt);
      s.pending = null;
      gainSkill(s, find(s, p.survivor), a.skill);
      return;
    }
    case "removeSpawn": {
      const i = Number(a.spawn);
      if (c.type !== "removeSpawn" || !Number.isInteger(i) || !s.spawns[i]) refuse(p.prompt);
      s.pending = null;
      removeSpawn(s, i);
      return;
    }
  }
}

export { log };
