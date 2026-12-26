import type { MarketData, Tx, UserData } from "../types";
import { addDays, closeTime, isoMinute, isWeekday, latest, minuteOf, tradingDay, tradingTime, TYPED_DAYS, valueOn } from "./time";
import { apply, empty, inOrder, type Position } from "./position";
import { portfolio } from "./portfolio";
import { priceAt } from "./tape";

/** Vanguard Total World Stock, a US-listed fund that follows the world market. */
export const BENCHMARK = "VT.US";

export const TINY = 1e-6;

export interface Point {
  /** Date of a close, or date and time of a price within the day. */
  at: string;
  /** Trading time, see time.ts. */
  x: number;
  value: number;
  /** Money put in and taken out since the previous point. */
  inflow: number;
  outflow: number;
}
export interface Series {
  points: Point[];
  /** Nothing was owned before the first point. */
  fresh: boolean;
}

const hasTime = (at: string) => at.length > 10;
export const timeOf = (at: string) => (hasTime(at) ? tradingTime(minuteOf(at)) : closeTime(at));

/** Money moving between the owner and the portfolio, in euros. */
export function flow(t: Tx): { inflow: number; outflow: number } {
  const eur = (t.qty * t.price) / t.fx;
  if (t.type === "buy") return { inflow: eur + t.fee, outflow: 0 };
  if (t.type === "fee") return { inflow: t.fee, outflow: 0 };
  if (t.type === "sell" || t.type === "dividend") return { inflow: 0, outflow: eur - t.fee };
  return { inflow: 0, outflow: 0 };
}

/** Goes through the transactions day by day. */
function ledger(user: UserData) {
  const txs = inOrder(user.txs);
  const held = new Map<string, Position>();
  let next = 0, inflow = 0, outflow = 0;
  return {
    held,
    /** Takes in everything up to and including a day. */
    until(day: string) {
      for (; next < txs.length && txs[next]!.date <= day; next++) {
        const t = txs[next]!, f = flow(t);
        held.set(t.instrumentId, apply(held.get(t.instrumentId) ?? empty(), t));
        inflow += f.inflow;
        outflow += f.outflow;
      }
    },
    /** Money moved since the previous call. */
    moved() {
      const m = { inflow, outflow };
      inflow = outflow = 0;
      return m;
    },
  };
}

/** Euro value of what is held, or null when a price or rate is unknown. */
function worth(held: Map<string, Position>, user: UserData, price: (id: string) => number | null, usdPerEur: number | null): number | null {
  let value = 0;
  for (const [id, p] of held) {
    if (p.qty === 0) continue;
    const local = price(id), fx = user.instruments[id]?.currency === "USD" ? usdPerEur : 1;
    if (local === null || fx === null) return null;
    value += (p.qty * local) / fx;
  }
  return value;
}

/** The total as shown on the first screen, placed at the time of its most recent price. */
function current(user: UserData, market: MarketData, today: string): Pick<Point, "at" | "x" | "value"> | null {
  const p = portfolio(user, market, today);
  if (p.missing.length > 0 || p.value === null) return null;
  const times = p.open.map((h) => h.price!.asOf), live = times.filter(hasTime);
  // A price typed in today has only a date, which would put now at the end of the day.
  const at = (live.length > 0 ? live : times).sort((a, b) => timeOf(a) - timeOf(b)).at(-1) ?? today;
  return { at, x: timeOf(at), value: p.value };
}

/** Value at each close since the first purchase, ending with now. Days on which any held price is unknown are left out. */
export function closeSeries(user: UserData, market: MarketData, today: string): Series {
  const first = inOrder(user.txs)[0]?.date;
  if (!first) return { points: [], fresh: true };
  const book = ledger(user), points: Point[] = [], now = current(user, market, today);
  for (let day = first; day <= today; day = addDays(day, 1)) {
    if (now && closeTime(day) >= now.x - TINY) break;
    book.until(day);
    if (!isWeekday(day)) continue;
    const value = worth(book.held, user,
      (id) => valueOn(market.history[id], day) ?? valueOn(user.manual[id], day, TYPED_DAYS), valueOn(market.usdPerEur, day));
    if (value !== null) points.push({ at: day, x: closeTime(day), value, ...book.moved() });
  }
  book.until(today);
  if (now) points.push({ ...now, ...book.moved() });
  return { points, fresh: true };
}

/** A US price at a minute: from the tape, or the close before it when nothing traded yet. */
function usPrice(market: MarketData, id: string, minute: number): number | null {
  const tape = market.minutes[id];
  if (!tape?.length) return null;
  return priceAt(tape, minute) ?? valueOn(market.history[id], addDays(tradingDay(minute), -1));
}

/** Value at every minute something held was traded in the past days, ending with now. Empty while a tape is missing. */
export function minuteSeries(user: UserData, market: MarketData, today: string): Series {
  const now = current(user, market, today);
  const used = new Set(user.txs.map((t) => t.instrumentId));
  const minutes = [...new Set([...used].flatMap((id) => (market.minutes[id] ?? []).map(([t]) => t)))].sort((a, b) => a - b);
  if (!now || minutes.length === 0) return { points: [], fresh: false };
  const book = ledger(user), points: Point[] = [];
  book.until(addDays(tradingDay(minutes[0]!), -1));
  book.moved(); // money from before the first minute
  const fresh = book.held.size === 0;
  for (const t of minutes) {
    const x = tradingTime(t), day = tradingDay(t);
    if (x >= now.x - TINY) break;
    book.until(day);
    if (book.held.size === 0) continue;
    const value = worth(book.held, user,
      (id) => (user.instruments[id]?.market === "US" ? usPrice(market, id, t) : valueOn(user.manual[id], day, TYPED_DAYS)), valueOn(market.usdPerEur, day));
    if (value !== null) points.push({ at: isoMinute(t), x, value, ...book.moved() });
  }
  if (points.length === 0) return { points, fresh };
  book.until(today);
  points.push({ ...now, ...book.moved() });
  return { points, fresh };
}

/** Euro price of the world fund at a point. */
export function fundPrice(market: MarketData, p: Point, last: boolean): number | null {
  const quote = market.quotes[BENCHMARK];
  const day = p.at.slice(0, 10), close = valueOn(market.history[BENCHMARK], day);
  const local = last && quote && quote.asOf.slice(0, 10) >= day ? quote.value
    : hasTime(p.at) ? usPrice(market, BENCHMARK, minuteOf(p.at)) ?? (last ? close : null) : close;
  const fx = last ? latest(market.usdPerEur)?.value ?? null : valueOn(market.usdPerEur, day);
  return local === null || fx === null ? null : local / fx;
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
