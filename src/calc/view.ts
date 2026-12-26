import type { Daily, Price, Tape, Tx } from "../types";
import { inOrder } from "./position";
import { flow, timeOf, TINY, type Point, type Series } from "./series";
import { addMonths, closeTime, isoMinute, openTime, SESSION, tradingTime } from "./time";

export const RANGES = ["hour", "day", "week", "month", "year", "all"] as const;
export type Range = (typeof RANGES)[number];

export interface Moment {
  at: string;
  x: number;
  main: number;
  /** The same money in the world fund, or left as it was. */
  other: number;
  /** What there would be if no price had moved since the start: the value then, with what was put in and taken out. */
  base: number;
  /** Money at work since the start of the view, for percentages. */
  money: number;
}
export interface View {
  moments: Moment[];
  /** The view starts with the very first purchase. */
  fresh: boolean;
  /** Prices within the day, not only closes. */
  fine: boolean;
}
export type Line = "main" | "other";
/** What prices did since the start. Charts draw this, so putting in money does not look like winning. */
export const rise = (m: Moment, line: Line): number => m[line] - m.base;

/** Drawn from prices within the day. Longer ranges use closes. */
const SHORT: readonly Range[] = ["hour", "day", "week"];
/** Trading minutes between two moments, for a stretch of so many sessions. */
const stepFor = (sessions: number) => (sessions <= 0.2 ? 1 : sessions <= 1.05 ? 5 : 30);
/** More moments than this do not fit on a phone. */
const MOST = 340;

/** Trading time at which a range starts, looking back from now. */
export function startOf(range: Range, now: Pick<Point, "at" | "x">): number {
  const day = now.at.slice(0, 10);
  switch (range) {
    case "hour": return now.x - 60 / SESSION;
    case "day": return Math.ceil(now.x - TINY) - 1; // the close before the latest session
    case "week": return now.x - 5;
    case "month": return closeTime(addMonths(day, -1));
    case "year": return closeTime(addMonths(day, -12));
    case "all": return -Infinity;
  }
}

/** Keeps the last point of each step, with the money that moved in the ones left out. */
function thin(points: Point[], step: number | undefined): Point[] {
  const first = points[0]!, width = (points.at(-1)!.x - first.x) / MOST;
  const slot = (p: Point) => (step ? Math.ceil((p.x * SESSION) / step - 1e-4) : Math.ceil((p.x - first.x) / width - 1e-9));
  if (!step && points.length <= MOST) return points;
  const kept: Point[] = [first];
  let inflow = 0, outflow = 0;
  points.forEach((p, i) => {
    if (i === 0) return;
    inflow += p.inflow;
    outflow += p.outflow;
    if (i < points.length - 1 && slot(points[i + 1]!) === slot(p)) return;
    kept.push({ ...p, inflow, outflow });
    inflow = outflow = 0;
  });
  return kept;
}

/**
 * One range of a series next to the same money somewhere else: by default left alone, so the gap is what prices did.
 * With `fund`, in units of a fund with that price. Null when there is nothing to draw.
 */
export function viewOf(minute: Series, close: Series, range: Range, fund?: (p: Point, last: boolean) => number | null): View | null {
  const fine = SHORT.includes(range) && minute.points.length > 1;
  if (!fine && (range === "hour" || range === "day")) return null;
  const { points, fresh } = fine ? minute : close, now = points.at(-1);
  if (!now) return null;
  const from = startOf(range, now), start = points.findLastIndex((p) => p.x <= from + TINY);
  // With few prices, the last one before the range can be too old to call this a week.
  if (start >= 0 && now.x - points[start]!.x > 1.6 * (now.x - from)) return null;
  const whole = start < 0 && fresh;
  const first = Math.max(0, start), picked = thin(points.slice(first), fine ? stepFor(now.x - points[first]!.x) : undefined);
  const moments: Moment[] = [];
  let units = 0, money = 0, base = 0;
  for (const [i, p] of picked.entries()) {
    const price = fund ? fund(p, i === picked.length - 1) : 1, net = p.inflow - p.outflow;
    if (price === null) {
      if (i === 0 || net !== 0) return null;
      continue;
    }
    if (i === 0 && !whole) { units = p.value / price; money = base = p.value; }
    else { units += net / price; money += p.inflow; base += net; }
    if (fund) units = Math.max(0, units); // a fund cannot hold less than nothing
    moments.push({ at: p.at, x: p.x, main: p.value, other: units * price, base, money });
  }
  return moments.length > 1 && moments.at(-1)!.x - moments[0]!.x > TINY ? { moments, fresh: whole, fine } : null;
}

export type Views = Record<Range, View | null>;
export function viewsOf(minute: Series, close: Series, fund?: (p: Point, last: boolean) => number | null): Views {
  const views = Object.fromEntries(RANGES.map((r) => [r, viewOf(minute, close, r, fund)])) as Views;
  // On the first day there is no close yet. All there is since the first purchase then fits in every longer range.
  if (views.week?.fresh) for (const r of ["month", "year", "all"] as const) views[r] ??= views.week;
  return views;
}

const still = (at: string, x: number, value: number): Point => ({ at, x, value, inflow: 0, outflow: 0 });

/** Height of a line at any time in a view. */
export function riseAt({ moments: m }: View, t: number, line: Line): number {
  let low = 0, high = m.length - 1;
  if (t <= m[0]!.x) return rise(m[0]!, line);
  if (t >= m[high]!.x) return rise(m[high]!, line);
  while (high - low > 1) { const mid = (low + high) >> 1; if (m[mid]!.x <= t) low = mid; else high = mid; }
  const a = m[low]!, b = m[high]!, from = rise(a, line);
  return from + (rise(b, line) - from) * ((t - a.x) / (b.x - a.x));
}

export interface Deal { x: number; type: "buy" | "sell"; /** In euros, with fees. */ eur: number }
/** Purchases and sales made during a view. They count from the opening of their day, see FORMULAS.md. */
export function dealsIn({ moments, fresh, fine }: View, txs: Tx[]): Deal[] {
  const first = moments[0]!, last = moments.at(-1)!, start = first.at.slice(0, 10);
  return inOrder(txs).flatMap((t) => {
    if ((t.type !== "buy" && t.type !== "sell") || t.date < start || (t.date === start && !fresh)) return [];
    const x = fine ? openTime(t.date) : closeTime(t.date), { inflow, outflow } = flow(t);
    return [{ x: Math.min(last.x, Math.max(first.x, x)), type: t.type, eur: inflow || outflow }];
  });
}

/** Price of one share as a series, from closes or from a tape, ending with the current price. */
export function priceSeries(prices: Daily | Tape | undefined, now: Price | null): Series {
  const points = Array.isArray(prices)
    ? prices.map(([t, v]) => still(isoMinute(t), tradingTime(t), v))
    : Object.keys(prices ?? {}).sort().map((day) => still(day, closeTime(day), prices![day]!));
  if (!now) return { points, fresh: false };
  const x = timeOf(now.asOf);
  return { points: [...points.filter((p) => p.x < x - TINY), still(now.asOf, x, now.value)], fresh: false };
}
