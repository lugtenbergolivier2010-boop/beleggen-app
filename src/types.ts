export type Currency = "EUR" | "USD";
export type Market = "US" | "AS" | "XETRA";
export type Kind = "stock" | "etf";
export type TxType = "buy" | "sell" | "dividend" | "fee" | "split";

export interface Instrument {
  id: string; // TICKER.MARKET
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

/** Prices within the day, oldest first. A minute is counted from 1970. */
export type Tape = [minute: number, price: number][];

/** What the owner entered. This is what a backup holds. */
export interface UserData {
  version: 1;
  instruments: Record<string, Instrument>;
  txs: Tx[];
  /** Prices the owner typed in, by date, for listings without a free source. */
  manual: Record<string, Daily>;
}

/** Everything that can be fetched again. */
export interface MarketData {
  quotes: Record<string, Price>;
  history: Record<string, Daily>;
  minutes: Record<string, Tape>;
  /** Stamp of the last request per code, see refresh.ts. */
  fetched: Record<string, string>;
  usdPerEur: Daily;
}

export interface Keys {
  finnhub: string;
  twelve: string;
}
