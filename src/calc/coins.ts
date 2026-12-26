export interface Coin { x: number; y: number; vx: number; vy: number; r: number; angle: number; color: string; mark: string }

const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
export const MOST_COINS = 42;

/** The smallest round amount per coin that keeps the pile countable. */
export const coinWorth = (total: number): number => STEPS.find((s) => total / s <= MOST_COINS) ?? total / MOST_COINS;

/** Whole coins per holding, adding up to the rounded total (largest remainders). */
export function coinCounts(values: number[], worth: number): number[] {
  const exact = values.map((v) => v / worth);
  const counts = exact.map(Math.floor);
  let left = Math.round(exact.reduce((a, b) => a + b, 0)) - counts.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) if (left-- > 0) counts[i]!++;
  return counts;
}

const BOUNCE = 0.34, HARD = 140, FRICTION = 0.985;

/**
 * One step of the pile. Speeds follow from where coins really end up, so a resting pile stays still;
 * only a hard knock bounces. Returns the fastest speed.
 */
export function stepCoins(coins: Coin[], w: number, h: number, gx: number, gy: number, dt: number, held: Coin | null): number {
  const before = coins.map((c) => {
    if (c !== held) { c.vx += gx * dt; c.vy += gy * dt; }
    return { x: c.x, y: c.y, vx: c.vx, vy: c.vy };
  });
  for (const c of coins) if (c !== held) { c.x += c.vx * dt; c.y += c.vy * dt; }
  const knocks = new Map<string, () => void>();

  for (let round = 0; round < 6; round++) {
    for (let i = 0; i < coins.length; i++) for (let j = i + 1; j < coins.length; j++) {
      const a = coins[i]!, b = coins[j]!;
      const dx = b.x - a.x, dy = b.y - a.y, near = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= near * near) continue;
      const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, deep = near - d;
      const wa = a === held ? 0 : b === held ? 1 : 0.5;
      a.x -= nx * deep * wa; a.y -= ny * deep * wa;
      b.x += nx * deep * (1 - wa); b.y += ny * deep * (1 - wa);
      const p = before[i]!, q = before[j]!, speed = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
      if (speed < -HARD) knocks.set(`${i} ${j}`, () => {
        const k = speed * BOUNCE;
        a.vx += k * nx * wa; a.vy += k * ny * wa;
        b.vx -= k * nx * (1 - wa); b.vy -= k * ny * (1 - wa);
      });
    }
    coins.forEach((c, i) => {
      const p = before[i]!;
      if (c.x < c.r) { c.x = c.r; if (p.vx < -HARD) knocks.set(`${i} left`, () => { c.vx = -p.vx * BOUNCE; }); }
      if (c.x > w - c.r) { c.x = w - c.r; if (p.vx > HARD) knocks.set(`${i} right`, () => { c.vx = -p.vx * BOUNCE; }); }
      if (c.y > h - c.r) { c.y = h - c.r; if (p.vy > HARD) knocks.set(`${i} floor`, () => { c.vy = -p.vy * BOUNCE; }); }
    });
  }
  coins.forEach((c, i) => {
    if (c === held) return;
    const p = before[i]!, touched = Math.abs(c.x - p.x - p.vx * dt) + Math.abs(c.y - p.y - p.vy * dt) > 1e-6;
    c.vx = ((c.x - p.x) / dt) * (touched ? FRICTION : 1);
    c.vy = ((c.y - p.y) / dt) * (touched ? FRICTION : 1);
  });
  knocks.forEach((f) => f());
  let fastest = 0;
  for (const c of coins) {
    c.angle += (c.vx * dt) / c.r;
    fastest = Math.max(fastest, Math.hypot(c.vx, c.vy));
  }
  return fastest;
}

/**
 * Gives a push to coins that balance on a single other one, which only works in theory.
 * A coin lies still when it is held from both sides, or when it stands on a flat side of the box.
 */
export function tip(coins: Coin[], w: number, h: number, gx: number, gy: number): boolean {
  const size = Math.hypot(gx, gy);
  if (size < 0.05) return false;
  const dx = gx / size, dy = gy / size;
  let any = false;
  for (const c of coins) {
    /** Directions in which something pushes this coin. */
    const flat: [number, number][] = [], round: [number, number][] = [];
    if (c.x < c.r + 0.8) flat.push([1, 0]);
    if (c.x > w - c.r - 0.8) flat.push([-1, 0]);
    if (c.y > h - c.r - 0.8) flat.push([0, -1]);
    for (const o of coins) {
      const x = c.x - o.x, y = c.y - o.y, d = Math.hypot(x, y);
      if (o !== c && d > 0 && d < c.r + o.r + 0.8) round.push([x / d, y / d]);
    }
    if (flat.some(([x, y]) => x * dx + y * dy < -0.95)) continue;
    // What pushes it down from above does not hold it.
    const aside = [...flat, ...round].filter(([x, y]) => x * dx + y * dy < 0.2).map(([x, y]) => x * dy - y * dx);
    const left = aside.some((n) => n < -0.03), right = aside.some((n) => n > 0.03);
    if (aside.length === 0 || (left && right)) continue;
    const push = (left ? -1 : right ? 1 : c.x > w / 2 ? -1 : 1) * 110;
    c.vx += push * dy;
    c.vy -= push * dx;
    any = true;
  }
  return any;
}
