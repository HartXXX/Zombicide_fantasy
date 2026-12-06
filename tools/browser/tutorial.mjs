// Q0 Danse Macabre played to a win by clicks: Clovis alone takes the blue Objective, opens the blue door, takes the
// green Objective, opens the green door and escapes through the Exit. Between Rounds the check clears the board of
// Zombies and gives the Zombie deck cards that spawn nothing (card 37), as the unit test does
// (src/engine/quest.test.ts). Doors open on the harness's seeded dice: a failed roll is tried again.
import { check, open } from "./lib.mjs";

const g = await open("?quest=q0&seed=5&survivors=clovis");
const { page } = g;
const quiet = () =>
  page.evaluate(() => {
    const s = structuredClone(window.__zbp.shared());
    s.zombies = [];
    s.zombieDeck = Array.from({ length: 30 }, () => 37);
    for (const o of s.objectives) if (!o.taken) o.color = o.zone === 11 ? "blue" : o.zone === 8 ? "green" : "red";
    window.__zbp.load(s);
  });
/** End the Turn first when Clovis has no Action left. */
const ready = async () => {
  const sv = (await g.shared()).survivors[0];
  if (sv.actions >= 3 + (sv.skills.includes("plus1-action") ? 1 : 0)) await end();
};
const move = async (z) => (await ready(), g.pick((c) => c.type === "move" && c.args.to === z, `a move to Zone ${z}`));
const take = async () => (await ready(), g.pick((c) => c.type === "take", "the Objective"));
const door = async (d) => {
  for (let i = 0; i < 8; i++) {
    await ready();
    await g.pick((c) => c.type === "open" && c.args.door === d, `door ${d}`);
    if ((await g.shared()).doors[d]) return;
  }
  throw new Error(`door ${d} stays shut`);
};
const end = async () => {
  await g.pick((c) => c.type === "end" && !c.args.escape, "end of the Turn");
  await quiet();
};
const zone = async () => (await g.shared()).survivors[0].zone;

await quiet();
await g.shot("q0-1-start");
await move(11);
await take();
check((await g.shared()).objectives.find((o) => o.zone === 11).taken, "the blue Objective is taken in room 11");
await move(12);
await move(6);
check((await page.evaluate(() => window.__zbp.choices())).some((c) => c.command.type === "open" && c.command.args.door === 5), "the blue door is offered once the blue Objective is in");
await door(5);
await g.shot("q0-2-blue-door");
await move(0);
await door(2);
await move(1);
await move(7);
await move(8);
await take();
await move(9);
check((await g.shared()).survivors[0].skills.includes("plus1-action"), "10 experience: Yellow, +1 Action");
await move(10);
await take();
await move(9);
await move(3);
await door(3);
await move(4);
check((await zone()) === 4, "Clovis stands in the Exit Zone");
await g.pick((c) => c.type === "end" && c.args.escape === true, "the escape");
await g.shot("q0-3-won");
const s = await g.shared();
check(s.result && s.result.won === true, "Q0 is won");
check((await page.textContent('[data-testid="result"]')).includes("won"), "the screen says so");
// Any command sent by hand after the end is refused by the command layer.
check(/over/i.test((await g.send("noise", { survivor: "clovis" })) ?? ""), "a command after the end is refused");
await g.close();
