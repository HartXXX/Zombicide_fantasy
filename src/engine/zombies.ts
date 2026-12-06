/**
 * The Zombies (rulebook pp. 18, 23-30): activation (attacks, then moves; Runners' second Action), splitting, spawning
 * (Zombie cards by Danger Level, Extra Activations, Double Spawns, Necromancers, running out of miniatures), building
 * spawns when a building is first opened (p. 20), and the End Phase (p. 8).
 *
 * The work is a queue of tasks in `Shared.tasks`, run in order by `drain` until a decision is needed (`pending`):
 * sharing Wounds among Survivors, a Shield's re-roll, a Skill to choose, a Spawn Zone to remove.
 */
import { questDef, zombieCard, ZTYPES, type ZType } from "../rules/data";
import { centre, distances, neighbours, sight } from "../rules/map";
import type { Seat, Shared, Survivor, Task } from "../rules/state";
import {
  addZombies, armorWorn, freeActions, available, board, countOf, danger, drawZombie, inHand, log, noiseAt, playing, removeZombie, roll,
  skillName, targets, wound, zname, zoneName, type Env,
} from "./core";
import { checkEnd, isLocked } from "./quest";
import { cardDef } from "../rules/data";

/** Run queued tasks until one needs a decision or the queue is empty. */
export function drain(s: Shared, env: Env): void {
  let guard = 0;
  while (!s.pending && s.tasks.length && !s.result) {
    if (++guard > 100000) throw new Error("The Zombies' tasks do not end.");
    const t = s.tasks.shift()!;
    runTask(s, t, env);
    checkEnd(s);
  }
}

function runTask(s: Shared, t: Task, env: Env): void {
  switch (t.k) {
    case "activate": {
      // An Activation: attacks, then moves; Runners then spend their second Action the same way (pp. 23, 25).
      const types = t.types;
      const list: Task[] = [{ k: "attack", types }, { k: "move", types }];
      if (!types || types.includes("runner")) list.push({ k: "attack", types: ["runner"] }, { k: "move", types: ["runner"] });
      s.tasks.unshift(...list);
      return;
    }
    case "attack":
      return attack(s, t.types);
    case "move":
      return move(s, t.types, t.skip ?? []);
    case "wounds":
      return wounds(s, t.zone, t.n, t.abomination, env);
    case "hurt": {
      const sv = s.survivors.find((x) => x.id === t.survivor)!;
      return takeWounds(s, sv, t.n, t.abomination, env);
    }
    case "spawnStep": {
      const zones = s.spawns.filter((x) => x.active).map((x) => x.zone);
      if (zones.length) s.tasks.unshift({ k: "spawn", zones, index: 0, cards: 1, building: false, extra: false });
      return;
    }
    case "spawn":
      return spawn(s, t, env);
    case "skill": {
      const sv = s.survivors.find((x) => x.id === t.survivor)!;
      s.pending = { kind: "skill", seat: sv.seat, survivor: sv.id, options: t.options, prompt: `${sv.name}: choose a Skill (${t.options.map(skillName).join(" or ")}).` };
      return;
    }
    case "removeSpawn":
      if (s.spawns.length) s.pending = { kind: "removeSpawn", seat: s.turn, prompt: "The Necromancer is dead: choose a Spawn Zone to remove (p. 30)." };
      return;
    case "endPhase":
      return endPhase(s);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Attacks (p. 23)

function attack(s: Shared, types: ZType[] | null): void {
  const skip: number[] = [];
  // A Necromancer escapes as soon as he activates on his escape Spawn Zone (p. 30); with every Spawn token in his
  // entry Zone there is no other, and he flees as soon as he activates ("Good ending", p. 30).
  if (s.necromancer && (!types || types.includes("necromancer"))) {
    const g = s.zombies.find((x) => x.type === "necromancer");
    const entry = s.necromancer.entry;
    if (g && (s.spawns.some((t) => t.zone === g.zone && t.zone !== entry) || s.spawns.every((t) => t.zone === entry))) {
      escapeNecromancer(s, g.zone);
    }
  }
  const zones = [...new Set(s.zombies.map((g) => g.zone))].sort((x, y) => x - y);
  for (const z of zones) {
    const here = targets(s, z);
    if (!here.length) continue;
    const n = s.zombies.filter((g) => g.zone === z && (!types || types.includes(g.type))).reduce((a, g) => a + g.n, 0);
    if (!n) continue;
    skip.push(z);
    const abom = types && !types.includes("abomination") ? 0 : countOf(s, z, "abomination");
    s.tasks.unshift({ k: "wounds", zone: z, n: n - abom, abomination: abom });
    log(s, `${n} Zombie${n > 1 ? "s" : ""} attack in ${zoneName(s, z)}.`);
  }
  const next = s.tasks.find((t) => t.k === "move");
  if (next && next.k === "move") next.skip = skip;
}

function escapeNecromancer(s: Shared, zone: number): void {
  const tokens = s.spawns.length;
  removeZombie(s, zone, "necromancer");
  const entry = s.necromancer!.entry;
  const tok = s.spawns.find((t) => t.color === "necromancer" && t.zone === entry);
  if (tok) tok.color = "red";
  s.necromancer = null;
  log(s, `The Necromancer escapes the board through ${zoneName(s, zone)}; his Spawn token becomes an ordinary one.`);
  if (tokens >= 6) {
    s.result = { won: false, why: "A Necromancer escaped with 6 Zombie Spawn tokens on the board (p. 29)." };
    s.phase = "over";
  }
}

/** Who decides how Wounds are shared: the seat with the most Survivors in the Zone (ZBP-9). */
function decider(list: Survivor[]): Seat {
  const count = new Map<Seat, number>();
  for (const x of list) count.set(x.seat, (count.get(x.seat) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
}

function wounds(s: Shared, zone: number, n: number, abomination: number, env: Env): void {
  const here = targets(s, zone);
  if (!here.length || n + abomination <= 0) return;
  if (here.length === 1) {
    takeWounds(s, here[0], n, abomination, env);
    return;
  }
  s.pending = {
    kind: "wounds",
    seat: decider(here),
    zone,
    n,
    abomination,
    prompt: `Share ${n + abomination} Wound${n + abomination > 1 ? "s" : ""}${abomination ? ` (${abomination} from the Abomination, no Armor)` : ""} among ${here.map((x) => x.name).join(", ")} (p. 23).`,
  };
}

/** The Armor value a Survivor rolls against, and whether a Shield may re-roll it (p. 23, Iron hide p. 53). */
export function armorFor(sv: Survivor): { value: number; plus: number; reroll: boolean } | null {
  const worn = armorWorn(sv);
  const shield = inHand(sv).some((c) => cardDef(c).kind === "shield");
  const iron = sv.skills.includes("iron-hide");
  if (worn !== null) {
    const plus = iron ? 1 : 0;
    if (shield && 4 < worn) return { value: 4, plus, reroll: false }; // the Shield's value instead, no re-roll
    return { value: worn, plus, reroll: shield };
  }
  if (shield) return { value: 4, plus: 0, reroll: false };
  if (iron) return { value: 5, plus: 0, reroll: false };
  return null;
}

export function takeWounds(s: Shared, sv: Survivor, n: number, abomination: number, env: Env): void {
  let left = n;
  const armor = n > 0 ? armorFor(sv) : null;
  if (armor) {
    const dice = roll(env, n);
    const saved = dice.filter((d) => Math.min(6, d + armor.plus) >= armor.value).length;
    log(s, `${sv.name} rolls Armor ${armor.value}+: ${dice.join(" ")} (${saved} saved).`);
    if (armor.reroll && saved < n) {
      s.pending = {
        kind: "armorReroll",
        seat: sv.seat,
        survivor: sv.id,
        dice,
        value: armor.value,
        wounds: n,
        abomination,
        prompt: `${sv.name}'s Armor saved ${saved} of ${n}: re-roll all the dice with the Shield (p. 23)?`,
      };
      return;
    }
    left = n - saved;
  }
  wound(s, sv, left + abomination, abomination ? "Zombies and the Abomination" : "Zombies");
}

/** Answer a Shield re-roll: the new dice replace the old (p. 23). */
export function armorReroll(s: Shared, yes: boolean, env: Env): void {
  const p = s.pending;
  if (!p || p.kind !== "armorReroll") return;
  s.pending = null;
  const sv = s.survivors.find((x) => x.id === p.survivor)!;
  const plus = sv.skills.includes("iron-hide") ? 1 : 0;
  let dice = p.dice;
  if (yes) {
    dice = roll(env, p.wounds);
    log(s, `${sv.name} re-rolls with the Shield: ${dice.join(" ")}.`);
  }
  const saved = dice.filter((d) => Math.min(6, d + plus) >= p.value).length;
  wound(s, sv, p.wounds - saved + p.abomination, "Zombies");
}

// ---------------------------------------------------------------------------------------------------------------
// Moves (p. 24)

/** First steps from `from` toward `to` by the shortest path; through closed doors only when no open path exists. */
export function firstSteps(s: Shared, from: number, to: number): number[] {
  const b = board(s);
  if (from === to) return [];
  const open = (d: number) => s.doors[d];
  let dist = distances(b, to, open);
  let pass = open;
  if (dist[from] === Infinity) {
    // No open path: as if all doors were open, locked doors excepted (p. 24).
    pass = (d: number) => s.doors[d] || !isLocked(s, d);
    dist = distances(b, to, pass);
    if (dist[from] === Infinity) return [];
  }
  const out: number[] = [];
  for (const n of neighbours(b, from)) {
    if (n.door !== undefined && !pass(n.door)) continue;
    if (dist[n.zone] !== dist[from] - 1) continue;
    // A Zombie at a closed door cannot go through it: it waits there (ZBP-7).
    if (n.door !== undefined && !s.doors[n.door]) continue;
    if (!out.includes(n.zone)) out.push(n.zone);
  }
  return out;
}

/** Where the Zombies of a Zone want to go (p. 24): first steps toward the noisiest Zone with Survivors they see, else the noisiest Zone. */
export function destinations(s: Shared, zone: number): number[] {
  const b = board(s);
  const seen = sight(b, s.doors, zone);
  const visible = [...seen.keys()].filter((z) => targets(s, z).length > 0);
  let goals: number[];
  if (visible.length) {
    const best = Math.max(...visible.map((z) => noiseAt(s, z)));
    goals = visible.filter((z) => noiseAt(s, z) === best);
  } else {
    let best = 0;
    for (let z = 0; z < b.zones.length; z++) best = Math.max(best, noiseAt(s, z));
    if (best === 0) return [];
    goals = [];
    for (let z = 0; z < b.zones.length; z++) if (noiseAt(s, z) === best) goals.push(z);
  }
  if (goals.includes(zone)) return [];
  const steps: number[] = [];
  for (const g of goals) for (const st of firstSteps(s, zone, g)) if (!steps.includes(st)) steps.push(st);
  return steps.sort((x, y) => x - y);
}

function move(s: Shared, types: ZType[] | null, skip: number[]): void {
  const b = board(s);
  const moves: { from: number; to: number; type: ZType; n: number }[] = [];
  const zones = [...new Set(s.zombies.map((g) => g.zone))].sort((x, y) => x - y);
  const added: Partial<Record<ZType, number>> = {};
  for (const z of zones) {
    if (skip.includes(z)) continue;
    const groups = s.zombies.filter((g) => g.zone === z && g.type !== "necromancer" && (!types || types.includes(g.type)));
    if (!groups.length) continue;
    const steps = destinations(s, z);
    if (!steps.length) continue;
    const k = steps.length;
    for (const g of groups) {
      if (k === 1 || g.type === "abomination") {
        // Abominations never split (p. 24); the players' choice of way is made for them: the lowest Zone (ZBP-14).
        moves.push({ from: z, to: steps[0], type: g.type, n: g.n });
        continue;
      }
      // Split into even groups, adding Zombies while miniatures last (p. 24).
      const base = Math.floor(g.n / k);
      const rem = g.n % k;
      const extra = rem ? Math.min(k - rem, available(s, g.type) - (added[g.type] ?? 0)) : 0;
      added[g.type] = (added[g.type] ?? 0) + extra;
      steps.forEach((to, i) => {
        const n = base + (i < rem + extra ? 1 : 0);
        if (n) moves.push({ from: z, to, type: g.type, n });
      });
      if (extra) log(s, `${extra} ${zname(g.type, extra)} join${extra > 1 ? "" : "s"} the split in ${zoneName(s, z)}.`);
      g.n += extra;
    }
  }
  // The Necromancer goes toward the nearest Spawn Zone other than his entry (p. 29).
  if (s.necromancer && (!types || types.includes("necromancer"))) {
    const g = s.zombies.find((x) => x.type === "necromancer");
    if (g && !skip.includes(g.zone)) {
      const escapes = s.spawns.filter((t) => t.zone !== s.necromancer!.entry).map((t) => t.zone);
      const dist = distances(b, g.zone, (d) => s.doors[d] || !isLocked(s, d));
      const reach = escapes.filter((z) => dist[z] < Infinity);
      if (reach.length) {
        const near = Math.min(...reach.map((z) => dist[z]));
        const goal = reach.filter((z) => dist[z] === near).sort((x, y) => x - y)[0];
        const st = firstSteps(s, g.zone, goal);
        if (st.length) moves.push({ from: g.zone, to: st[0], type: "necromancer", n: 1 });
      }
    }
  }
  for (const m of moves) {
    removeZombie(s, m.from, m.type, m.n);
    addZombies(s, m.to, m.type, m.n);
  }
  if (moves.length) log(s, `${types ? types.map((t) => zname(t, 2)).join(", ") : "Zombies"} move.`);
}

// ---------------------------------------------------------------------------------------------------------------
// Spawns (pp. 20, 25-30)

/** Place Zombies; when the miniatures run out, those placed and all of the type get an extra Activation (p. 28). */
export function place(s: Shared, zone: number, type: ZType, n: number): boolean {
  const room = available(s, type);
  const put = Math.min(room, n);
  addZombies(s, zone, type, put);
  if (put) log(s, `${put} ${zname(type, put)} appear${put > 1 ? "" : "s"} in ${zoneName(s, zone)}.`);
  if (put < n) {
    log(s, `No ${zname(type, 2)} left in the box: all ${zname(type, 2)} get an extra Activation (p. 28).`);
    return true;
  }
  return false;
}

function spawn(s: Shared, t: Extract<Task, { k: "spawn" }>, env: Env): void {
  const zone = t.zones[t.index];
  let doubles = 0;
  const after: Task[] = [];
  for (let i = 0; i < t.cards; i++) {
    const n = drawZombie(s, env);
    if (n === null) break;
    const card = zombieCard(n);
    if (card.kind === "double") {
      doubles++;
      log(s, `Double Spawn in ${zoneName(s, zone)}: no Zombies here, two cards for the next Zone (p. 26).`);
      continue;
    }
    after.push(...resolveCard(s, zone, n));
  }
  // The next Zone, or back to the first after the last (p. 27).
  const last = t.index === t.zones.length - 1;
  let cont: Task | null = null;
  if (doubles) cont = { ...t, index: last ? 0 : t.index + 1, cards: 2 * doubles, extra: t.extra || last };
  else if (!t.extra && !last) cont = { ...t, index: t.index + 1, cards: 1 };
  if (cont) after.push(cont);
  s.tasks.unshift(...after);
}

/** Resolve one Zombie card drawn for a Zone; returns what must happen at once. */
function resolveCard(s: Shared, zone: number, n: number): Task[] {
  const card = zombieCard(n);
  const level = danger(s);
  const q = questDef(s.quest);
  if (card.kind === "extra") {
    if (level === "blue") {
      log(s, `Extra Activation (${zname(card.type!, 2)}): no effect at the Blue Danger Level (p. 26).`);
      return [];
    }
    log(s, `Extra Activation: all ${zname(card.type!, 2)} activate (p. 26).`);
    return [{ k: "activate", types: [card.type!], why: "card" }];
  }
  if (card.kind === "necromancer") return necromancerAppears(s, zone);
  const line = card.lines![["blue", "yellow", "orange", "red"].indexOf(level)];
  if (!line) {
    log(s, `No Zombies in ${zoneName(s, zone)} (card ${n}, ${level} line).`);
    return [];
  }
  const type: ZType = q.abominationAsFatty && line.type === "abomination" ? "fatty" : line.type;
  return place(s, zone, type, line.count) ? [{ k: "activate", types: [type], why: "miniatures" }] : [];
}

/** A Necromancer appears (p. 29): his own Spawn token on his entry Zone and a spawn for it; if one is already on the board, every Necromancer gets an extra Activation. */
export function necromancerAppears(s: Shared, zone: number): Task[] {
  if (s.necromancer || available(s, "necromancer") === 0) {
    log(s, "Another Necromancer card: the Necromancer on the board gets an extra Activation (p. 29).");
    return [{ k: "activate", types: ["necromancer"], why: "necromancer" }];
  }
  addZombies(s, zone, "necromancer", 1);
  s.necromancer = { entry: zone };
  s.spawns.push({ zone, color: "necromancer", active: true });
  sortSpawns(s);
  log(s, `A Necromancer appears in ${zoneName(s, zone)} with his Necromancer Spawn token.`);
  return [{ k: "spawn", zones: [zone], index: 0, cards: 1, building: false, extra: false }];
}

/** Spawn Zones are resolved clockwise around the board's centre, from twelve o'clock (p. 25, ZBP-5); stacked tokens one after another. */
export function sortSpawns(s: Shared): void {
  const b = board(s);
  const cr = b.rows / 2;
  const cc = b.cols / 2;
  const angle = (z: number) => {
    const [r, c] = centre(b, z);
    const a = Math.atan2(c - cc, cr - r); // 0 at twelve o'clock, growing clockwise
    return a < 0 ? a + 2 * Math.PI : a;
  };
  s.spawns.sort((x, y) => angle(x.zone) - angle(y.zone) || x.zone - y.zone);
}

/** First opening of a building: a Zombie card for each of its Zones, in the order given (p. 20). Vaults never spawn. */
export function revealBuilding(s: Shared, building: number, order?: number[]): void {
  if (s.revealed[building]) return;
  s.revealed[building] = true;
  const rooms = board(s).buildings[building];
  let zones = rooms;
  if (order && order.length) {
    if (order.length !== rooms.length || !rooms.every((z) => order.includes(z))) throw new Error("bad order");
    zones = order;
  }
  log(s, `The building is opened for the first time: Zombies spawn in its ${zones.length} Zone${zones.length > 1 ? "s" : ""} (p. 20).`);
  s.tasks.unshift({ k: "spawn", zones, index: 0, cards: 1, building: true, extra: false });
}

/** Kill the Necromancer: a Spawn Zone is removed (p. 30). */
export function necromancerKilled(s: Shared): void {
  s.tasks.unshift({ k: "removeSpawn" });
}
export function removeSpawn(s: Shared, index: number): void {
  const t = s.spawns[index];
  s.spawns.splice(index, 1);
  log(s, `The Spawn Zone in ${zoneName(s, t.zone)} is removed.`);
  if (s.necromancer === null) for (const x of s.spawns) if (x.color === "necromancer") x.color = "red";
}

// ---------------------------------------------------------------------------------------------------------------
// End Phase (p. 8)

function endPhase(s: Shared): void {
  checkEnd(s, true);
  if (s.result) return;
  s.noise = s.noise.map(() => 0);
  for (const sv of s.survivors) {
    sv.done = false;
    sv.actions = 0;
    sv.searched = false;
    sv.cast = [];
    sv.empty = [];
    sv.invisible = false;
    sv.arranging = false;
    sv.free = freeActions(sv.skills);
  }
  s.first = (s.first + 1) % s.seats.length;
  s.turn = s.first;
  s.round++;
  s.phase = "players";
  s.active = null;
  advanceTurn(s);
  log(s, `Round ${s.round}.`);
}

/** The seat to play: the first one, from the first player on, with a Survivor yet to take his Turn. */
export function advanceTurn(s: Shared): void {
  const n = s.seats.length;
  for (let i = 0; i < n; i++) {
    const seat = (s.turn + i) % n;
    if (playing(s).some((x) => x.seat === seat && !x.done)) {
      s.turn = seat;
      return;
    }
  }
  // Every Survivor has played: the Zombies' Phase (p. 23).
  s.phase = "zombies";
  s.active = null;
  log(s, "The Zombies' Phase.");
  s.tasks.push({ k: "activate", types: null, why: "phase" }, { k: "spawnStep" }, { k: "endPhase" });
}

export { ZTYPES };
