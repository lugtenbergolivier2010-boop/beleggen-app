import type { Tx } from "../types";

export interface Position {
  qty: number;
  /** Remaining cost in euros, purchase fees included. */
  cost: number;
  /** Remaining cost in the instrument's own currency, without fees. */
  costLocal: number;
  /** Remaining cost in euros, without fees. */
  costNet: number;
  realized: number;
  dividends: number;
  fees: number;
}

export const empty = (): Position =>
  ({ qty: 0, cost: 0, costLocal: 0, costNet: 0, realized: 0, dividends: 0, fees: 0 });

const EPS = 1e-9;

export const inOrder = (txs: Tx[]): Tx[] =>
  [...txs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

/** Average-cost method. Throws when more is sold than owned. */
export function apply(p: Position, t: Tx): Position {
  const eur = (t.qty * t.price) / t.fx;
  switch (t.type) {
    case "buy":
      return { ...p, qty: p.qty + t.qty, cost: p.cost + eur + t.fee,
        costLocal: p.costLocal + t.qty * t.price, costNet: p.costNet + eur };
    case "sell": {
      if (t.qty > p.qty + EPS) throw new Error("oversold");
      const left = Math.max(0, 1 - t.qty / p.qty);
      const keep = left < EPS ? 0 : left;
      return { ...p, qty: p.qty * keep, cost: p.cost * keep, costLocal: p.costLocal * keep,
        costNet: p.costNet * keep, realized: p.realized + eur - t.fee - p.cost * (1 - keep) };
    }
    case "dividend":
      return { ...p, dividends: p.dividends + eur - t.fee };
    case "fee":
      return { ...p, fees: p.fees + t.fee };
    case "split":
      return { ...p, qty: p.qty * t.qty };
  }
}

export const position = (txs: Tx[]): Position => inOrder(txs).reduce(apply, empty());

/** Name of the first instrument that would be oversold, or null. */
export function firstOversold(txs: Tx[]): string | null {
  for (const id of new Set(txs.map((t) => t.instrumentId))) {
    try { position(txs.filter((t) => t.instrumentId === id)); } catch { return id; }
  }
  return null;
}
