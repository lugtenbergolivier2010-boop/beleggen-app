import type { Instrument, Tx, TxType, UserData } from "../types";
import { parseNumber } from "./number";
import { firstOversold } from "./position";
import { flow } from "./series";

export interface Draft {
  type: TxType; ticker: string; market: Instrument["market"]; kind: Instrument["kind"]; name: string;
  date: string; qty: string; price: string; fx: string; fee: string;
}
export type Errors = Partial<Record<keyof Draft, string>>;

export const needsQty = (t: TxType) => t === "buy" || t === "sell" || t === "split";
export const needsPrice = (t: TxType) => t === "buy" || t === "sell" || t === "dividend";
export const currencyOf = (m: Instrument["market"]) => (m === "US" ? "USD" as const : "EUR" as const);
export const idOf = (d: Draft) => `${d.ticker.trim().toUpperCase()}.${d.market}`;

/** Turns what was typed into a transaction, or says per field what is wrong. */
export function check(d: Draft, user: UserData, today: string): { errors: Errors; instrument: Instrument; tx: Tx } {
  const errors: Errors = {};
  const above = (k: "qty" | "price" | "fx", needed: boolean): number => {
    const n = parseNumber(d[k]);
    if (needed && !n) errors[k] = "Enter a number above 0.";
    return n ?? 0;
  };
  const instrument: Instrument = user.instruments[idOf(d)] ?? {
    id: idOf(d), ticker: d.ticker.trim().toUpperCase(), market: d.market, kind: d.kind,
    name: d.name.trim() || d.ticker.trim().toUpperCase(), currency: currencyOf(d.market) };
  if (!/^[A-Z0-9][A-Z0-9-]{0,11}$/.test(instrument.ticker)) errors.ticker = "Enter the ticker, for example ASML. Write BRK.B as BRK-B.";
  if (!d.date) errors.date = "Pick a date.";
  else if (d.date > today) errors.date = "This date is in the future.";
  const fee = d.fee.trim() === "" ? 0 : parseNumber(d.fee);
  if (fee === null || (d.type === "fee" && fee === 0)) errors.fee = "Enter an amount in euros.";
  const tx: Tx = {
    id: "", type: d.type, instrumentId: instrument.id, date: d.date, fee: fee ?? 0, createdAt: 0,
    qty: needsQty(d.type) ? above("qty", true) : 1,
    price: needsPrice(d.type) ? above("price", true) : 0,
    fx: instrument.currency === "USD" && needsPrice(d.type) ? above("fx", true) : 1,
  };
  if (Object.keys(errors).length === 0 && firstOversold([...user.txs, { ...tx, createdAt: Infinity }]))
    errors.qty = "You did not own this many shares on that date.";
  return { errors, instrument, tx };
}

/** Euros paid or received, as a preview. Null while something is missing. */
export function amount(tx: Tx, errors: Errors): number | null {
  if (errors.qty || errors.price || errors.fx || errors.fee || tx.type === "split") return null;
  const f = flow(tx);
  return f.inflow || f.outflow;
}
