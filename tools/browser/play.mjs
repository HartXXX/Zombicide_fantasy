// A game of Q2 The Black Book (six Survivors) played by clicking seeded random choices until it ends or 400 clicks
// pass; then Q10's 3x3 board is drawn. Checks: no refusal of an offered choice, no page error, the view hides the
// decks and face-down Objectives, and the screen follows the state.
import { check, open } from "./lib.mjs";

let x = 7;
const rnd = (n) => ((x = (x * 1103515245 + 12345) % 2147483648), x % n);
const g = await open("?quest=q2&seed=11");
const { page } = g;
await g.shot("q2-start");
let clicks = 0;
let refused = 0;
for (; clicks < 400; clicks++) {
  const all = await g.choices();
  if (!all.length) break;
  // Prefer anything but ending the Turn, so Survivors act.
  const acts = all.filter((l) => !/end the Turn/.test(l));
  const pick = acts.length && rnd(4) ? acts[rnd(acts.length)] : all[all.length - 1];
  await page.getByRole("button", { name: pick, exact: true }).first().click();
  if (await page.locator('[data-testid="note"]').count()) refused++;
}
const s = await g.shared();
console.log(`${clicks} clicks, round ${s.round}, phase ${s.phase}${s.result ? `, ${s.result.why}` : ""}`);
await g.shot("q2-played");
check(refused === 0, "no offered choice was refused");
const view = await page.evaluate(() => window.__zbp.view());
check(view.shared.equipment.length === 0 && view.shared.zombieDeck.length === 0, "the view carries no deck order");
check(view.shared.objectives.every((o) => o.taken || o.color === "red"), "face-down Objectives show red");
const shown = await page.textContent('[data-testid="status"]');
check(shown.includes(`Round ${s.round}`), "the header shows the Round");
await page.selectOption('[data-testid="quest"]', "q10");
await page.waitForFunction(() => [...document.querySelectorAll(".map img")].length === 9);
await page.waitForFunction(() => [...document.querySelectorAll(".map img")].every((i) => i.complete && i.naturalWidth > 0));
await g.shot("q10-start");
check((await g.shared()).quest === "q10", "a new quest from the menu");
await g.close();
