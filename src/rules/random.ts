/**
 * Randomness is an input: the caller passes `random` (a function giving numbers in [0, 1)). Tests and probes use a
 * seeded generator (`seeded`); the site's server passes crypto randomness. Nothing in the rules calls Math.random.
 */
export type Random = () => number;

/** A seeded generator (mulberry32). */
export function seeded(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A uniformly shuffled copy (Fisher-Yates). */
export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const r = random();
    const j = Math.min(i, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * (i + 1))));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
