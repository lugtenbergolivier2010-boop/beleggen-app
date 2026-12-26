import type { Instrument, MarketData, Price, UserData } from "../types";
import { isoMinute, isOld, latest } from "./time";
import { position, type Position } from "./position";

export type Flag = "no price" | "no exchange rate" | "old price" | "price entered by you";

export interface Holding extends Position {
  instrument: Instrument;
  price: Price | null;
  /** Average price paid per share, in the instrument's currency, without fees. */
  avgPrice: number | null;
  value: number | null;
  unrealized: number | null;
  /** The part of `unrealized` caused by the dollar moving against the euro. */
  fxEffect: number | null;
  gain: number | null;
  gainPct: number | null;
  weight: number | null;
  flags: Flag[];
}

export interface Portfolio {
  open: Holding[];
  closed: Holding[];
  value: number | null;
  cost: number;
  unrealized: number;
  fxEffect: number;
  realized: number;
  dividends: number;
  fees: number;
  gain: number;
  gainPct: number | null;
  /** Holdings left out of the totals because a price or rate is missing. */
  missing: Holding[];
}

/** The most recent of live quote, last minute, last close and manual price. */
export function bestPrice(i: Instrument, user: UserData, market: MarketData): Price | null {
  const minute = market.minutes[i.id]?.at(-1);
  const close = latest(market.history[i.id]);
  const typed = latest(user.manual[i.id]);
  const options = [
    market.quotes[i.id],
    minute && { value: minute[1], currency: i.currency, asOf: isoMinute(minute[0]), source: "Twelve Data" },
    close && { value: close.value, currency: i.currency, asOf: close.day, source: "Twelve Data" },
    typed && { value: typed.value, currency: i.currency, asOf: typed.day, source: "Entered by you" },
  ].filter((p): p is Price => !!p);
  // On the same day a time beats a bare date: the close of an unfinished day is an earlier price.
  return options.sort((a, b) => (a.asOf < b.asOf ? 1 : a.asOf > b.asOf ? -1 : 0))[0] ?? null;
}

function holding(i: Instrument, user: UserData, market: MarketData, today: string): Holding {
  const p = position(user.txs.filter((t) => t.instrumentId === i.id));
  const price = bestPrice(i, user, market);
  const fx = i.currency === "EUR" ? 1 : latest(market.usdPerEur)?.value ?? null;
  const flags: Flag[] = [];
  if (p.qty > 0) {
    if (!price) flags.push("no price");
    if (fx === null) flags.push("no exchange rate");
    const typed = price?.source === "Entered by you";
    if (price && isOld(price.asOf, typed, today)) flags.push("old price");
    if (typed) flags.push("price entered by you");
  }
  const known = p.qty === 0 || (price !== null && fx !== null);
  const local = price ? p.qty * price.value : 0;
  const value = !known ? null : p.qty === 0 ? 0 : local / fx!;
  const unrealized = value === null ? null : value - p.cost;
  const fxEffect = value === null ? null
    : p.qty === 0 || p.costLocal === 0 ? 0 : value - (local * p.costNet) / p.costLocal;
  const gain = unrealized === null ? null : unrealized + p.realized + p.dividends - p.fees;
  return {
    ...p, instrument: i, price, value, unrealized, fxEffect, gain, flags, weight: null,
    avgPrice: p.qty > 0 ? p.costLocal / p.qty : null,
    gainPct: unrealized === null || p.cost === 0 ? null : unrealized / p.cost,
  };
}

const sum = (xs: Holding[], f: (h: Holding) => number | null) => xs.reduce((s, h) => s + (f(h) ?? 0), 0);

export function portfolio(user: UserData, market: MarketData, today: string): Portfolio {
  const used = new Set(user.txs.map((t) => t.instrumentId));
  const all = Object.values(user.instruments).filter((i) => used.has(i.id))
    .map((i) => holding(i, user, market, today));
  const missing = all.filter((h) => h.value === null);
  const priced = all.filter((h) => h.value !== null);
  const total = sum(priced, (h) => h.value);
  const open = all.filter((h) => h.qty > 0)
    .map((h) => ({ ...h, weight: h.value === null || total === 0 ? null : h.value / total }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  const cost = sum(priced, (h) => h.cost);
  const unrealized = sum(priced, (h) => h.unrealized);
  return {
    open, missing, cost, unrealized,
    closed: all.filter((h) => h.qty === 0),
    value: open.length > 0 && missing.length === open.length ? null : total,
    fxEffect: sum(priced, (h) => h.fxEffect),
    realized: sum(all, (h) => h.realized),
    dividends: sum(all, (h) => h.dividends),
    fees: sum(all, (h) => h.fees),
    gain: unrealized + sum(all, (h) => h.realized + h.dividends - h.fees),
    gainPct: cost === 0 ? null : unrealized / cost,
  };
}
