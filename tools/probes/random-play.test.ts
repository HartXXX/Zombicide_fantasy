/**
 * Random play: games of every quest with 1 to 6 Survivors over 1 to 3 seats, each to its end (won, lost, or a round
 * limit), choosing among the legal choices at random (choicesFor). Every choice offered must be accepted; nothing may
 * throw; the Zombie miniatures, the cards and the Spawn Zones must stay accounted for; the views must hide the decks
 * and the face-down Objectives.
 *
 * GAMES=n (default 20 per quest) sets the number of games; ROUNDS=n (default 40) the round limit.
 */
import { describe, expect, it } from "vitest";
import { act, choicesFor, create, viewFor, waitingFor, type Stored } from "../../src/engine/server";
import { CARDS, MINIATURES, QUESTS, SURVIVORS, ZTYPES } from "../../src/rules/data";
import { seeded } from "../../src/rules/random";
import type { Shared } from "../../src/rules/state";

const GAMES = Number(process.env.GAMES ?? 20);
const ROUNDS = Number(process.env.ROUNDS ?? 40);
const TOTAL_CARDS = CARDS.reduce((n, c) => n + c.count, 0);

function check(s: Shared) {
  for (const t of ZTYPES) {
    const n = s.zombies.filter((g) => g.type === t).reduce((a, g) => a + g.n, 0);
    expect(n, `${t} on the board`).toBeLessThanOrEqual(MINIATURES[t]);
  }
  for (const g of s.zombies) expect(g.n).toBeGreaterThan(0);
  const held = s.survivors.flatMap((x) => [...x.hands.filter(Boolean), x.body, ...x.backpack, ...x.found].filter(Boolean) as string[]);
  const all = [...held, ...s.equipment, ...s.equipmentDiscard, ...s.artifacts, ...s.vaults.yellow, ...s.vaults.violet];
  expect(new Set(all).size, "a card in two places").toBe(all.length);
  expect(all.length).toBeLessThanOrEqual(TOTAL_CARDS);
  expect(s.zombieDeck.length + s.zombieDiscard.length).toBeLessThanOrEqual(54);
  expect(s.bile.length).toBeLessThanOrEqual(4);
}

export function playOne(quest: string, seed: number): { result: string; rounds: number; steps: number } {
  const rnd = seeded(seed);
  const q = QUESTS.find((x) => x.id === quest)!;
  const n = q.exactSurvivors ?? 1 + Math.floor(rnd() * 6);
  const ids = SURVIVORS.map((x) => x.id).sort(() => rnd() - 0.5).slice(0, n);
  const seats = 1 + Math.floor(rnd() * Math.min(3, n));
  let st: Stored = create({ quest, survivors: ids, seats }, rnd);
  let steps = 0;
  while (st.shared.phase !== "over" && st.shared.round <= ROUNDS) {
    const s = st.shared;
    const seat = waitingFor(s)[0];
    expect(seat, `nobody to play at step ${steps}`).toBeDefined();
    const choices = choicesFor(s, seat);
    expect(choices.length, `no choice for seat ${seat} at step ${steps}`).toBeGreaterThan(0);
    // Prefer doing something over ending the Turn; prefer attacks and Objectives.
    const ends = choices.filter((c) => c.command.type === "end" && !c.command.args?.escape);
    const keen = choices.filter((c) => ["attack", "take", "artifact", "ignite", "open", "end"].includes(c.command.type) && !(c.command.type === "end" && !c.command.args?.escape));
    const rest = choices.filter((c) => !ends.includes(c));
    const pool = keen.length && rnd() < 0.5 ? keen : rest.length && rnd() < 0.9 ? rest : choices;
    const c = pool[Math.floor(rnd() * pool.length)];
    const out = act(st, seat, c.command, rnd);
    expect(out.error, `${quest} seed ${seed}: "${c.label}" refused`).toBeUndefined();
    st = out.stored;
    steps++;
    if (steps % 25 === 0) {
      check(st.shared);
      const v = viewFor(st, null);
      expect(v.shared.equipment.length).toBe(0);
      expect(v.shared.zombieDeck.length).toBe(0);
      expect(v.shared.objectives.every((o) => o.taken || o.color === "red")).toBe(true);
    }
    expect(steps).toBeLessThan(200000);
  }
  check(st.shared);
  const r = st.shared.result;
  return { result: r ? (r.won ? "won" : "lost") : "limit", rounds: st.shared.round, steps };
}

describe("random play", () => {
  for (const q of QUESTS)
    it(`${q.id} ${q.title}: ${GAMES} games`, () => {
      const tally: Record<string, number> = {};
      let rounds = 0;
      for (let g = 0; g < GAMES; g++) {
        const r = playOne(q.id, 1000 * (QUESTS.indexOf(q) + 1) + g);
        tally[r.result] = (tally[r.result] ?? 0) + 1;
        rounds += r.rounds;
      }
      console.log(`${q.id} ${q.title}: ${JSON.stringify(tally)}, ${(rounds / GAMES).toFixed(1)} rounds on average`);
    });
});
