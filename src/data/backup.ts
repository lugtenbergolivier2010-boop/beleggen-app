import type { Instrument, Tx, UserData } from "../types";
import { firstOversold } from "../calc/position";

const MARKETS = ["US", "AS", "XETRA"], TYPES = ["buy", "sell", "dividend", "fee", "split"];
const rec = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0;
const day = (x: unknown) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);

const goodInstrument = (id: string, i: unknown): i is Instrument => rec(i) && i.id === id
  && typeof i.ticker === "string" && MARKETS.includes(i.market as string) && id === `${i.ticker}.${i.market}`
  && typeof i.name === "string" && ["stock", "etf"].includes(i.kind as string) && ["EUR", "USD"].includes(i.currency as string);
const goodTx = (t: unknown): t is Tx => rec(t) && typeof t.id === "string" && TYPES.includes(t.type as string)
  && typeof t.instrumentId === "string" && day(t.date) && num(t.qty) && t.qty > 0 && num(t.price) && num(t.fx) && t.fx > 0
  && num(t.fee) && num(t.createdAt);

/** Checks every record. Throws rather than loading half a file. */
export function parseUserData(text: string): UserData {
  let j: unknown;
  try { j = JSON.parse(text); } catch { throw new Error("This file is not a backup from this app."); }
  if (!rec(j) || j.version !== 1 || !rec(j.instruments) || !Array.isArray(j.txs) || !rec(j.manual))
    throw new Error("This file is not a backup from this app.");
  const instruments = j.instruments;
  const manualOk = Object.values(j.manual).every((p) => rec(p) && num(p.value) && p.value > 0 && typeof p.asOf === "string"
    && typeof p.source === "string" && ["EUR", "USD"].includes(p.currency as string));
  const ok = manualOk && Object.entries(instruments).every(([id, i]) => goodInstrument(id, i))
    && j.txs.every((t) => goodTx(t) && t.instrumentId in instruments);
  if (!ok || firstOversold(j.txs as Tx[])) throw new Error("This backup is damaged. Nothing was changed.");
  return { version: 1, instruments: instruments as UserData["instruments"], txs: j.txs as Tx[], manual: j.manual as UserData["manual"] };
}
