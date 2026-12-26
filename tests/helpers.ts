import type { Instrument, MarketData, Tx, UserData } from "../src/types";

// Fictional instruments, for tests only.
export const usd: Instrument = { id: "AAA.US", ticker: "AAA", market: "US", name: "Test A", kind: "stock", currency: "USD" };
export const eur: Instrument = { id: "EEE.AS", ticker: "EEE", market: "AS", name: "Test E", kind: "etf", currency: "EUR" };

let n = 0;
export const tx = (t: Partial<Tx>): Tx =>
  ({ id: `t${++n}`, type: "buy", instrumentId: eur.id, date: "2027-01-04", qty: 1, price: 0, fx: 1, fee: 0, createdAt: n, ...t });
export const user = (txs: Tx[]): UserData =>
  ({ version: 1, instruments: { [usd.id]: usd, [eur.id]: eur }, txs, manual: {} });
export const market = (m: Partial<MarketData> = {}): MarketData =>
  ({ quotes: {}, history: {}, fetched: {}, usdPerEur: {}, calls: { day: "", n: 0 }, ...m });
