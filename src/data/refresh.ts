import type { Daily, Keys, MarketData, UserData } from "../types";
import { BENCHMARK } from "../calc/series";
import { position } from "../calc/position";
import { addDays } from "../calc/time";
import { closes, message, SourceError, usdPerEur, usQuote } from "./sources";

/** Free requests a minute at Twelve Data. */
const PER_MINUTE = 8;
type Patch = (f: (m: MarketData) => MarketData) => void;

export const held = (user: UserData): string[] => Object.keys(user.instruments)
  .filter((id) => position(user.txs.filter((t) => t.instrumentId === id)).qty > 0);

const everUsed = (user: UserData) => [...new Set(user.txs.map((t) => t.instrumentId))];

const firstDate = (user: UserData) => user.txs.map((t) => t.date).sort()[0];

/** First day a series is needed from: a week before the first transaction. */
const startFor = (user: UserData, today: string) => addDays(firstDate(user) ?? today, -7);

/** Asks again on a new day, or when an earlier transaction needs older prices. */
const stamp = (from: string, today: string) => `${today} from ${from}`;

/** Where to continue: at the last stored day, which may have been unfinished, or from the start. */
function since(stored: Daily | undefined, from: string): string {
  const days = Object.keys(stored ?? {}).sort();
  return days.length > 0 && days[0]! <= addDays(from, 7) ? days.at(-1)! : from;
}

/** US codes still to ask for: own holdings first, the world fund last. */
export function due(user: UserData, m: MarketData, today: string): string[] {
  const own = everUsed(user).filter((id) => user.instruments[id]?.market === "US" && id !== BENCHMARK);
  if (user.txs.length === 0) return [];
  return [...own, BENCHMARK].filter((c) => m.fetched[c] !== stamp(startFor(user, today), today)).slice(0, PER_MINUTE);
}

export async function refreshQuotes(user: UserData, keys: Keys, patch: Patch): Promise<string[]> {
  if (!keys.finnhub) return [];
  const problems = new Set<string>();
  for (const id of held(user)) {
    const i = user.instruments[id]!;
    if (i.market !== "US") continue;
    try {
      const q = await usQuote(i.ticker, keys.finnhub);
      patch((m) => ({ ...m, quotes: { ...m.quotes, [id]: q } }));
    } catch (e) {
      const unknown = e instanceof SourceError && e.problem === "unknown";
      problems.add(unknown ? `${i.ticker}: ${message(e)}` : message(e));
      if (!unknown) break;
    }
  }
  return [...problems];
}

/** Closes and exchange rates: one request per code per day. */
export async function refreshDaily(user: UserData, m: MarketData, keys: Keys, today: string, patch: Patch): Promise<string[]> {
  const problems = new Set<string>();
  const from = startFor(user, today);
  const done = stamp(from, today);
  // A year of rates at least, so the form can fill one in for an older purchase.
  const ratesFrom = [from, addDays(today, -365)].sort()[0]!;

  const rates = async () => {
    if (m.fetched.ECB === done) return;
    try {
      const got = await usdPerEur(since(m.usdPerEur, ratesFrom));
      patch((x) => ({ ...x, usdPerEur: { ...x.usdPerEur, ...got }, fetched: { ...x.fetched, ECB: done } }));
    } catch (e) { problems.add(message(e)); }
  };
  const waiting = rates(); // slow at times, so the closes do not wait for it
  for (const code of keys.twelve ? due(user, m, today) : []) {
    const ticker = code.slice(0, -".US".length);
    try {
      const got = await closes(ticker, since(m.history[code], from), keys.twelve);
      patch((x) => ({ ...x, history: { ...x.history, [code]: { ...x.history[code], ...got } }, fetched: { ...x.fetched, [code]: done } }));
    } catch (e) {
      const unknown = e instanceof SourceError && e.problem === "unknown";
      problems.add(unknown ? `${ticker}: ${message(e)}` : message(e));
      if (!unknown) break;
      patch((x) => ({ ...x, fetched: { ...x.fetched, [code]: done } })); // the answer will be the same all day
    }
  }
  await waiting;
  return [...problems];
}
