// Helpers for driving the one-screen harness with Playwright.
//
//   npx vite --port 5241 --strictPort &                       # the harness (5199 may be another game's)
//   BASE=http://localhost:5241/ SHOTS=<dir> node tools/browser/tutorial.mjs
//
// Screenshots go to SHOTS (default ./shots, git-ignored). The harness's dice come from its seed (?seed=), so a run
// repeats exactly.
import { createRequire } from "node:module";
import fs from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
export const SHOTS = process.env.SHOTS ?? "shots";
export const BASE = process.env.BASE ?? "http://localhost:5241/";

export async function open(query = "", opts = {}) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: opts.viewport ?? { width: 1500, height: 1000 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push("CONSOLE " + m.text());
  });
  await page.goto(BASE + query);
  await page.waitForSelector('[data-testid="map"]');
  await page.waitForFunction(() => [...document.querySelectorAll(".map img")].every((i) => i.complete && i.naturalWidth > 0));
  const g = { browser, page, errors };
  g.shared = () => page.evaluate(() => window.__zbp.shared());
  g.choices = () => page.evaluate(() => window.__zbp.choices().map((c) => c.label));
  /** Click the button whose label matches (string: exact, RegExp: test). */
  g.click = async (label) => {
    const labels = await g.choices();
    const want = labels.find((l) => (typeof label === "string" ? l === label : label.test(l)));
    if (!want) throw new Error(`no choice ${label}; choices: ${labels.join(" / ")}`);
    await page.getByRole("button", { name: want, exact: true }).first().click();
  };
  /** Click the button of the first choice whose command passes `pred({ type, args })`. */
  g.pick = async (pred, what = "a choice") => {
    const all = await page.evaluate(() => window.__zbp.choices());
    const c = all.find((x) => pred({ type: x.command.type, args: x.command.args ?? {} }));
    if (!c) throw new Error(`no ${what}; choices: ${all.map((x) => x.label).join(" / ")}`);
    await page.getByRole("button", { name: c.label, exact: true }).first().click();
    return c.label;
  };
  /** Send a command by hand, as a site's client could. */
  g.send = (type, args = {}) => page.evaluate(([t, a]) => window.__zbp.send(t, a), [type, args]);
  g.shot = async (name) => {
    await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
    console.log(`shot ${SHOTS}/${name}.png`);
  };
  g.close = async () => {
    await browser.close();
    if (errors.length) {
      console.error(errors.join("\n"));
      process.exitCode = 1;
    }
  };
  return g;
}

export function check(cond, what) {
  if (!cond) {
    console.error("FAILED: " + what);
    process.exitCode = 1;
  } else console.log("ok   " + what);
}
