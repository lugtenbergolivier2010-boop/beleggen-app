export type Currency = "EUR" | "USD";
export type Market = "US" | "AS" | "XETRA";
export type Kind = "stock" | "etf";
export type TxType = "buy" | "sell" | "dividend" | "fee" | "split";

export interface Instrument {
  id: string; // TICKER.MARKET, the same code EODHD uses
  ticker: string;
  market: Market;
  name: string;
  kind: Kind;
  currency: Currency;
}

export interface Tx {
  id: string;
  type: TxType;
  instrumentId: string;
  date: string; // YYYY-MM-DD
  /** Shares for buy and sell, new shares per old share for a split, 1 otherwise. */
  qty: number;
  /** Price per share for buy and sell, total amount received for a dividend, 0 otherwise. */
  price: number;
  /** Units of the instrument's currency per euro on that day. 1 for EUR. */
  fx: number;
  /** Always in euros. */
  fee: number;
  createdAt: number;
}

export interface Price {
  value: number;
  currency: Currency;
  asOf: string; // ISO date or date-time
  source: string;
}

/** Closing prices or rates by date. */
export type Daily = Record<string, number>;

/** What the owner entered. This is what a backup holds. */
export interface UserData {
  version: 1;
  instruments: Record<string, Instrument>;
  txs: Tx[];
  manual: Record<string, Price>;
}

/** Everything that can be fetched again. */
export interface MarketData {
  quotes: Record<string, Price>;
  history: Record<string, Daily>;
  /** Day on which the history of a code was last requested. */
  fetched: Record<string, string>;
  usdPerEur: Daily;
  calls: { day: string; n: number };
}

export interface Keys {
  finnhub: string;
  eodhd: string;
}
