/**
 * The quests' special rules (rulebook pp. 38-50, paraphrased in vendor/quests.json): coloured doors and Vault doors
 * that wait for an Objective, Objectives' effects, and winning and losing.
 */
import { cardDef, levelOf, LEVELS, questDef, type WinCondition } from "../rules/data";
import type { Shared, Survivor } from "../rules/state";
import { board, inventory, log, playing, zombiesIn } from "./core";

/** A door that cannot be opened yet, and that Zombies cannot pass (p. 20, p. 24). */
export function isLocked(s: Shared, door: number): boolean {
  const q = questDef(s.quest);
  const d = board(s).doors[door];
  const key = d.vault ? `vault:${d.vault}` : `door:${d.color}`;
  const need = q.locks?.[key];
  if (!need) return false;
  if (need === "all") return !s.objectives.every((o) => o.taken);
  return !s.objectives.some((o) => o.taken && o.color === need);
}

function met(s: Shared, c: WinCondition): boolean {
  const named = questDef(s.quest).map.named;
  switch (c.kind) {
    case "escape":
      return s.survivors.some((x) => x.state === "escaped") && playing(s).length === 0;
    case "allObjectives":
      return s.objectives.every((o) => o.taken);
    case "kill":
      return s.kills[c.type] > 0;
    case "objectiveOnTile":
      return s.objectives.some((o) => o.taken && o.tile === c.tile);
    case "artifacts":
      return s.artifactsTaken >= c.n;
    case "danger":
      return s.survivors.some((x) => x.state !== "dead" && LEVELS.indexOf(levelOf(x.xp)) >= LEVELS.indexOf(c.level));
    case "food": {
      const have: Record<string, number> = {};
      for (const x of playing(s)) for (const card of inventory(x)) have[cardDef(card).id] = (have[cardDef(card).id] ?? 0) + 1;
      return Object.entries(c.need).every(([k, n]) => (have[k] ?? 0) >= n);
    }
    case "inVault":
      return s.events.includes(`inVault:${c.color}`);
    case "spawnsIn":
      return s.spawns.length > 0 && s.spawns.every((t) => t.zone === named[c.zone]);
    case "dragonFireIn":
      return s.events.includes(`fire:${named[c.zone]}`);
  }
}

/** Check the quest's stages (in order) and the ways to lose. `endPhase`: an End Phase is under way (Q4). */
export function checkEnd(s: Shared, endPhase = false): void {
  if (s.result) return;
  const q = questDef(s.quest);
  if (endPhase) {
    for (const stage of q.win.slice(s.stage, s.stage + 1))
      for (const c of stage)
        if (c.kind === "inVault") {
          const vault = board(s).zones.findIndex((z) => z.vault === c.color);
          const starters = s.survivors;
          if (starters.every((x) => x.state === "playing" && x.zone === vault) && zombiesIn(s, vault) === 0) s.events.push(`inVault:${c.color}`);
        }
  }
  while (s.stage < q.win.length && q.win[s.stage].every((c) => met(s, c))) {
    s.stage++;
    s.events = [];
    if (s.stage < q.win.length) log(s, `Objective reached. Next: ${q.objectives[Math.min(s.stage, q.objectives.length - 1)]}`);
  }
  if (s.stage >= q.win.length) {
    s.result = { won: true, why: `${q.title}: the quest is won.` };
    s.phase = "over";
    log(s, s.result.why);
    return;
  }
  if (!playing(s).length) {
    const why = s.survivors.some((x) => x.state === "escaped") ? "No Survivor is left on the board and the quest is not won." : "All the Survivors have been eliminated (p. 8).";
    s.result = { won: false, why };
    s.phase = "over";
    log(s, why);
    return;
  }
  // "With all Survivors" (escape) and Famine's "all starting Survivors": a dead Survivor makes them impossible (ZBP-6).
  const needsAll = q.win.slice(s.stage).some((st) => st.some((c) => c.kind === "escape" || c.kind === "inVault"));
  if (needsAll && s.survivors.some((x) => x.state === "dead")) {
    s.result = { won: false, why: "A Survivor is dead: the quest needs all of them (ZBP-6)." };
    s.phase = "over";
    log(s, s.result.why);
  }
}

/** Event conditions (Dragon Fire in a named Zone) only count while their stage is the current one. */
export function event(s: Shared, name: string): void {
  const q = questDef(s.quest);
  const stage = q.win[s.stage];
  if (!stage) return;
  const named = q.map.named;
  if (stage.some((c) => c.kind === "dragonFireIn" && `fire:${named[c.zone]}` === name)) s.events.push(name);
}

export function starting(s: Shared): Survivor[] {
  return s.survivors;
}
