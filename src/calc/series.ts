import type { MarketData, Tx, UserData } from "../types";
import { addDays, isWeekday, valueOn } from "./time";
import { apply, empty, inOrder, type Position } from "./position";
import { portfolio } from "./portfolio";

/** Vanguard Total World Stock, a US-listed fund that follows the world market. */
export const BENCHMARK = "VT.US";

/** A typed-in price stays in use for a month, a close for a week. */
const TYPED_DAYS = 31;

export interface Point {
  date: string;
  value: number;
  /** Value per instrument, adds up to `value`. */
  parts: Record<string, number>;
  /** Remaining cost of what was owned that day. */
  cost: number;
  /** Money put in and taken out since the previous point. */
  inflow: number;
  outflow: number;
}

/** Money moving between the owner and the portfolio, in euros. */
export function flow(t: Tx): { inflow: number; outflow: number } {
  const eur = (t.qty * t.price) / t.fx;
  if (t.type === "buy") return { inflow: eur + t.fee, outflow: 0 };
  if (t.type === "fee") return { inflow: t.fee, outflow: 0 };
  if (t.type === "sell" || t.type === "dividend") return { inflow: 0, outflow: eur - t.fee };
  return { inflow: 0, outflow: 0 };
}

/** Daily value from closing prices. Days on which any held price is unknown are left out. */
export function valueSeries(user: UserData, market: MarketData, today: string): Point[] {
  const txs = inOrder(user.txs);
  const first = txs[0]?.date;
  if (!first) return [];
  const held = new Map<string, Position>();
  const points: Point[] = [];
  let next = 0, inflow = 0, outflow = 0;

  for (let day = first; day <= today; day = addDays(day, 1)) {
    for (; next < txs.length && txs[next]!.date <= day; next++) {
      const t = txs[next]!;
      held.set(t.instrumentId, apply(held.get(t.instrumentId) ?? empty(), t));
      const f = flow(t);
      inflow += f.inflow;
      outflow += f.outflow;
    }
    if (day !== today && !isWeekday(day)) continue;
    const now = day === today ? portfolio(user, market, today) : null;
    if (now && (now.missing.length > 0 || now.value === null)) continue;
    let value: number | null = now ? now.value : 0;
    let cost = 0;
    const parts: Record<string, number> = {};
    for (const h of now?.open ?? []) parts[h.instrument.id] = h.value!;
    for (const [id, p] of held) {
      cost += p.cost;
      if (now || p.qty === 0 || value === null) continue;
      const close = valueOn(market.history[id], day) ?? valueOn(user.manual[id], day, TYPED_DAYS);
      const fx = user.instruments[id]?.currency === "USD" ? valueOn(market.usdPerEur, day) : 1;
      if (close === null || fx === null) { value = null; continue; }
      parts[id] = (p.qty * close) / fx;
      value += parts[id];
    }
    if (value === null) continue;
    points.push({ date: day, value, parts, cost, inflow, outflow });
    inflow = outflow = 0;
  }
  return points;
}

/** Time-weighted return: money in counts from the start of a period, money out until its end. */
export function timeWeightedReturn(points: Point[]): number | null {
  let factor = 1, previous = 0, counted = 0;
  for (const p of points) {
    const base = previous + p.inflow;
    if (base > 0) { factor *= (p.value + p.outflow) / base; counted++; }
    previous = p.value;
  }
  return counted === 0 ? null : factor - 1;
}

export interface Comparison { date: string; value: number; parts: Record<string, number>; benchmark: number }

/** The same money on the same days in the world fund instead. Null when a price is missing on a day money moved. */
export function compare(points: Point[], market: MarketData): Comparison[] | null {
  let units = 0;
  const out: Comparison[] = [];
  for (const p of points) {
    const close = valueOn(market.history[BENCHMARK], p.date);
    const fx = valueOn(market.usdPerEur, p.date);
    if (close === null || fx === null) {
      if (p.inflow > 0 || p.outflow > 0) return null;
      continue;
    }
    const price = close / fx;
    units = Math.max(0, units + (p.inflow - p.outflow) / price);
    out.push({ date: p.date, value: p.value, parts: p.parts, benchmark: units * price });
  }
  return out;
}
