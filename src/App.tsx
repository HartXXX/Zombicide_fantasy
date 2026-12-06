/**
 * The one-screen test harness (a developer's page, not offered to players): the quest's tiles as the save lays them,
 * the Zones, doors, tokens, Zombies and Survivors drawn over them, every legal command as a button, and the log.
 * Every change goes through the server module (`act`), the same code a site's server would run. The seat waited on
 * plays (hot seat). `window.__zbp` serves the browser checks.
 *
 * URL: ?quest=q0&seed=3&survivors=clovis,ann (defaults: q0, seed 1, all six Survivors).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { cardName, levelOf, QUESTS, questDef, SURVIVORS, ZNAME, ZTYPES } from "./rules/data";
import { boardFor, type Board } from "./rules/map";
import { seeded, type Random } from "./rules/random";
import type { Shared, Survivor } from "./rules/state";
import { actionLimit, skillName } from "./engine/core";
import { act, create, viewFor, type Choice, type Stored, type View } from "./engine/server";

const CELL = 96;
const TILE = CELL * 3;
const BASE = import.meta.env.BASE_URL;

const SPAWN_COLOR: Record<string, string> = { red: "#c62828", green: "#2e7d32", necromancer: "#4a148c" };
const OBJ_COLOR: Record<string, string> = { red: "#c62828", blue: "#1565c0", green: "#2e7d32" };
const DOOR_COLOR: Record<string, string> = { neutral: "#b71c1c", blue: "#1565c0", green: "#2e7d32", yellow: "#f9a825", violet: "#7b1fa2" };
const LEVEL_COLOR: Record<string, string> = { blue: "#1e88e5", yellow: "#fdd835", orange: "#fb8c00", red: "#e53935" };
const ZLETTER: Record<string, string> = { walker: "W", fatty: "F", runner: "R", abomination: "A", necromancer: "N" };

interface Options { quest: string; seed: number; survivors: string[] }

function readOptions(): Options {
  const p = new URLSearchParams(window.location.search);
  const quest = QUESTS.some((q) => q.id === p.get("quest")) ? p.get("quest")! : "q0";
  const seed = Number(p.get("seed")) || 1;
  const ids = (p.get("survivors") ?? "").split(",").filter((x) => SURVIVORS.some((s) => s.id === x));
  return { quest, seed, survivors: ids.length ? ids : SURVIVORS.map((s) => s.id) };
}

function start(o: Options): { stored: Stored; random: Random; error?: string } {
  const random = seeded(o.seed);
  try {
    return { stored: create({ quest: o.quest, survivors: o.survivors }, random), random };
  } catch (e) {
    // A quest that needs an exact number of Survivors (Famine): fall back to all six.
    const stored = create({ quest: o.quest }, random);
    return { stored, random, error: String((e as Error).message) };
  }
}

declare global {
  interface Window {
    __zbp?: {
      shared: () => Shared;
      view: () => View;
      choices: () => Choice[];
      send: (type: string, args?: Record<string, unknown>) => string | null;
      choose: (label: string | RegExp) => string | null;
      /** Replace the game's state (browser checks set up a position this way, as the unit tests do). */
      load: (shared: Shared) => void;
    };
  }
}

export default function App() {
  const [opts, setOpts] = useState<Options>(readOptions);
  const game = useRef(start(opts));
  const [stored, setStored] = useState<Stored>(game.current.stored);
  const [note, setNote] = useState<string | null>(game.current.error ?? null);
  const [zone, setZone] = useState<number | null>(null);

  const s = stored.shared;
  const b = boardFor(s.quest);
  const seat = s.pending ? s.pending.seat : s.turn;
  const view = useMemo(() => viewFor(stored, seat), [stored, seat]);

  const send = (type: string, args: Record<string, unknown> = {}): string | null => {
    const cur = game.current.stored;
    const sNow = cur.shared;
    const who = sNow.pending ? sNow.pending.seat : sNow.turn;
    const r = act(cur, who, { type, args }, game.current.random);
    if (r.error) {
      setNote(r.error);
      return r.error;
    }
    game.current.stored = r.stored;
    setStored(r.stored);
    setNote(null);
    return null;
  };

  const restart = (o: Options) => {
    const url = new URL(window.location.href);
    url.searchParams.set("quest", o.quest);
    url.searchParams.set("seed", String(o.seed));
    window.history.replaceState(null, "", url);
    game.current = start(o);
    setOpts(o);
    setStored(game.current.stored);
    setNote(game.current.error ?? null);
    setZone(null);
  };

  useEffect(() => {
    window.__zbp = {
      shared: () => game.current.stored.shared,
      view: () => viewFor(game.current.stored, game.current.stored.shared.pending ? game.current.stored.shared.pending.seat : game.current.stored.shared.turn),
      choices: () => window.__zbp!.view().choices,
      send,
      choose: (label) => {
        const c = window.__zbp!.choices().find((x) => (typeof label === "string" ? x.label === label : label.test(x.label)));
        if (!c) return `No choice ${String(label)}`;
        return send(c.command.type, c.command.args ?? {});
      },
      load: (shared) => {
        game.current.stored = { ...game.current.stored, shared };
        setStored(game.current.stored);
      },
    };
  });

  const choices = view.choices.filter((c) => zone === null || mentions(c, zone));
  const q = questDef(s.quest);

  return (
    <div className="app">
      <header>
        <strong>Zombicide: Black Plague</strong> <span className="dim">test harness</span>
        <select value={opts.quest} onChange={(e) => restart({ ...opts, quest: e.target.value })} data-testid="quest">
          {QUESTS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.id.toUpperCase()} {x.title}
            </option>
          ))}
        </select>
        <label>
          seed <input type="number" value={opts.seed} onChange={(e) => restart({ ...opts, seed: Number(e.target.value) || 1 })} style={{ width: 60 }} />
        </label>
        <span className="status" data-testid="status">
          Round {s.round} · {s.phase === "over" ? (s.result?.won ? "WON" : "LOST") : s.phase} · {s.seats[seat]?.name}
        </span>
      </header>
      <main>
        <section className="board">
          <MapView s={view.shared} b={b} selected={zone} onSelect={(z) => setZone(zone === z ? null : z)} />
          <Vaults s={view.shared} b={b} counts={view.counts.vaults} selected={zone} onSelect={(z) => setZone(zone === z ? null : z)} />
          <div className="quest">
            <h3>{q.title}</h3>
            <ul>
              {q.objectives.map((o, i) => (
                <li key={i} className={i < s.stage ? "done" : ""}>
                  {o}
                </li>
              ))}
            </ul>
            <details>
              <summary>Special rules</summary>
              <ul>
                {q.rules.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </details>
          </div>
        </section>
        <section className="side">
          {s.result && <div className={`result ${s.result.won ? "won" : "lost"}`} data-testid="result">{s.result.why}</div>}
          {note && <div className="note" data-testid="note">{note}</div>}
          {view.pending && <div className="prompt">{view.pending.prompt}</div>}
          <div className="choices" data-testid="choices">
            {zone !== null && (
              <div className="dim">
                Choices about Zone {zone} <button onClick={() => setZone(null)}>all</button>
              </div>
            )}
            {choices.map((c, i) => (
              <button key={i} onClick={() => send(c.command.type, c.command.args ?? {})}>
                {c.label}
              </button>
            ))}
          </div>
          <Survivors s={s} />
          <div className="decks dim">
            Equipment deck {view.counts.equipment} · Zombie deck {view.counts.zombies} · Dragon Bile on {view.shared.bile.length} Zone(s) · Noise tokens{" "}
            {Object.values(view.shared.noise).reduce((a, n) => a + n, 0)}
          </div>
          <ol className="log" data-testid="log">
            {s.log.slice(-60).reverse().map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}

function mentions(c: Choice, zone: number): boolean {
  const a = c.command.args ?? {};
  return a.to === zone || a.zone === zone || (Array.isArray(a.path) && a.path.includes(zone));
}

function centre(b: Board, z: number): [number, number] {
  const cells = b.zones[z].cells;
  const [r, c] = cells[Math.floor((cells.length - 1) / 2)];
  return [c * CELL + CELL / 2, r * CELL + CELL / 2];
}

function MapView({ s, b, selected, onSelect }: { s: Shared; b: Board; selected: number | null; onSelect: (z: number) => void }) {
  const m = questDef(s.quest).map;
  const W = b.cols * CELL;
  const H = b.rows * CELL;
  const walls = m.edges.filter((e) => e.kind === "wall");
  return (
    <div className="map" style={{ width: W, height: H }} data-testid="map">
      {m.tiles.map((t, i) => (
        <img
          key={i}
          src={`${BASE}tiles/${t.side}.jpg`}
          alt={t.side}
          style={{ left: t.col * TILE, top: t.row * TILE, width: TILE, height: TILE, transform: `rotate(${-90 * t.turns}deg)` }}
        />
      ))}
      <svg width={W} height={H}>
        {b.zones.map((z, i) =>
          z.cells.map(([r, c], j) => (
            <rect
              key={`${i}-${j}`}
              x={c * CELL}
              y={r * CELL}
              width={CELL}
              height={CELL}
              className={`cell ${selected === i ? "sel" : ""}`}
              onClick={() => onSelect(i)}
              data-zone={i}
            >
              <title>
                Zone {i} ({z.kind}, {z.tile})
              </title>
            </rect>
          )),
        )}
        {walls.map((e, i) => {
          const [[ra, ca], [rb, cb]] = [e.a, e.b];
          const line = ra === rb ? [cb * CELL, ra * CELL, cb * CELL, ra * CELL + CELL] : [ca * CELL, rb * CELL, ca * CELL + CELL, rb * CELL];
          return <line key={i} x1={line[0]} y1={line[1]} x2={line[2]} y2={line[3]} className="wall" />;
        })}
        {b.doors.map((d, i) => {
          if (!d.at) return null;
          const open = s.doors[i];
          const { r, c, dir } = d.at;
          const x = dir === "E" ? (c + 1) * CELL - 5 : c * CELL + CELL / 2 - 16;
          const y = dir === "E" ? r * CELL + CELL / 2 - 16 : (r + 1) * CELL - 5;
          return (
            <rect key={i} x={x} y={y} width={dir === "E" ? 10 : 32} height={dir === "E" ? 32 : 10} fill={open ? "none" : DOOR_COLOR[d.color]} stroke={DOOR_COLOR[d.color]} strokeWidth={open ? 3 : 1} data-door={i}>
              <title>
                Door {i}: {d.color} {open ? "(open)" : "(closed)"}
              </title>
            </rect>
          );
        })}
        {m.vaultDoors.map((v, i) => {
          const di = b.doors.findIndex((d) => d.vault === v.color && d.zones[0] === v.zone);
          return <rect key={i} x={v.c * CELL + 6} y={v.r * CELL + 6} width={18} height={18} fill={s.doors[di] ? "none" : DOOR_COLOR[v.color]} stroke={DOOR_COLOR[v.color]} strokeWidth={3} />;
        })}
        {m.exit.map((e, i) => (
          <text key={i} x={e.c * CELL + CELL / 2} y={e.r * CELL + 14} className="exit">
            EXIT
          </text>
        ))}
        {s.spawns.map((t, i) => {
          const [x, y] = centre(b, t.zone);
          return (
            <g key={i} opacity={t.active ? 1 : 0.45} data-spawn={t.color}>
              <rect x={x - 30} y={y - CELL / 2 + 4} width={60} height={14} rx={2} fill={SPAWN_COLOR[t.color]} stroke="#000" />
              <text x={x} y={y - CELL / 2 + 15} className="spawn">
                {t.color === "necromancer" ? "NECRO" : "SPAWN"}
              </text>
            </g>
          );
        })}
        {s.objectives.filter((o) => !o.taken).map((o, i) => {
          const [x, y] = centre(b, o.zone);
          return (
            <g key={i} data-objective={o.zone}>
              <rect x={x + 14} y={y - 30} width={20} height={20} fill="#111" stroke={OBJ_COLOR[o.color]} strokeWidth={3} />
              <text x={x + 24} y={y - 15} fill={OBJ_COLOR[o.color]} className="obj">
                X
              </text>
            </g>
          );
        })}
        {s.bile.map((z, i) => {
          const [x, y] = centre(b, z);
          return <circle key={i} cx={x - 22} cy={y - 18} r={7} fill="#7cb342" stroke="#33691e" />;
        })}
        {[...new Set(s.zombies.map((g) => g.zone))].map((z) => {
          const [x, y] = centre(b, z);
          const label = ZTYPES.map((t) => {
            const n = s.zombies.filter((g) => g.zone === z && g.type === t).reduce((a, g) => a + g.n, 0);
            return n ? `${ZLETTER[t]}${n}` : "";
          }).filter(Boolean);
          return (
            <g key={z} data-zombies={z}>
              <rect x={x - 32} y={y + 4} width={64} height={16} rx={3} className="zbadge" />
              <text x={x} y={y + 16} className="ztext">
                {label.join(" ")}
              </text>
            </g>
          );
        })}
        {s.survivors.filter((x) => x.state === "playing" && b.zones[x.zone].kind !== "vault").map((x) => {
          const [cx, cy] = centre(b, x.zone);
          const here = s.survivors.filter((y) => y.state === "playing" && y.zone === x.zone);
          const k = here.indexOf(x);
          return (
            <g key={x.id} data-survivor={x.id}>
              <circle cx={cx - 24 + (k % 3) * 24} cy={cy - 6 + Math.floor(k / 3) * 22 - 4} r={10} fill={LEVEL_COLOR[levelOf(x.xp)]} stroke={s.active === x.id ? "#fff" : "#000"} strokeWidth={s.active === x.id ? 3 : 1} />
              <text x={cx - 24 + (k % 3) * 24} y={cy - 6 + Math.floor(k / 3) * 22} className="stext">
                {x.name.slice(0, 2)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Vaults({ s, b, counts, selected, onSelect }: { s: Shared; b: Board; counts: Record<string, number>; selected: number | null; onSelect: (z: number) => void }) {
  const vz = b.zones.map((z, i) => ({ z, i })).filter((x) => x.z.kind === "vault");
  if (!vz.length) return null;
  return (
    <div className="vaults">
      {vz.map(({ z, i }) => {
        const inside = s.survivors.filter((x) => x.state === "playing" && x.zone === i);
        const zs = s.zombies.filter((g) => g.zone === i);
        return (
          <div key={i} className={`vault ${selected === i ? "sel" : ""}`} style={{ borderColor: DOOR_COLOR[z.vault!] }} onClick={() => onSelect(i)} data-zone={i}>
            <b>{z.vault} Vault</b> (Zone {i}) · {counts[z.vault!]} card(s)
            {s.vaults[z.vault!].length > 0 && <div className="dim">{s.vaults[z.vault!].map(cardName).join(", ")}</div>}
            {inside.length > 0 && <div>{inside.map((x) => x.name).join(", ")}</div>}
            {zs.length > 0 && <div>{zs.map((g) => `${g.n} ${ZNAME[g.type]}`).join(", ")}</div>}
          </div>
        );
      })}
    </div>
  );
}

function Survivors({ s }: { s: Shared }) {
  return (
    <table className="survivors" data-testid="survivors">
      <tbody>
        {s.survivors.map((x: Survivor) => (
          <tr key={x.id} className={`${x.state} ${s.active === x.id ? "active" : ""}`}>
            <td>
              <span className="lvl" style={{ background: LEVEL_COLOR[levelOf(x.xp)] }} />
              <b>{x.name}</b> <span className="dim">seat {x.seat + 1}</span>
              <div className="dim">
                {x.state === "playing" ? `Zone ${x.zone}` : x.state} · {x.xp} XP · {x.wounds} Wound(s) · Actions {x.actions}/{actionLimit(x)}
                {x.free.length ? ` + free ${x.free.join(", ")}` : ""} {x.done ? "· done" : ""}
              </div>
              <div>
                Hands: {x.hands.map((h) => (h ? cardName(h) : "—")).join(" | ")} · Body: {x.body ? cardName(x.body) : "—"}
              </div>
              {x.backpack.length > 0 && <div className="dim">Backpack: {x.backpack.map(cardName).join(", ")}</div>}
              {x.found.length > 0 && <div className="found">Found: {x.found.map(cardName).join(", ")}</div>}
              <div className="dim">Skills: {x.skills.map(skillName).join(", ")}</div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
