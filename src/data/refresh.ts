import type { Keys, MarketData, UserData } from "../types";
import { BENCHMARK } from "../calc/series";
import { position } from "../calc/position";
import { addDays, latest } from "../calc/time";
import { closes, message, SourceError, usdPerEur, usQuote } from "./sources";

export const DAILY_CALLS = 20;
type Patch = (f: (m: MarketData) => MarketData) => void;

export const held = (user: UserData): string[] => Object.keys(user.instruments)
  .filter((id) => position(user.txs.filter((t) => t.instrumentId === id)).qty > 0);

const everUsed = (user: UserData) => [...new Set(user.txs.map((t) => t.instrumentId))];

/** Codes whose closes were not requested today: own holdings first, then the longest ago. */
export function due(user: UserData, m: MarketData, today: string): string[] {
  const own = everUsed(user);
  if (own.length === 0) return [];
  const left = m.calls.day === today ? DAILY_CALLS - m.calls.n : DAILY_CALLS;
  return [...own, BENCHMARK].filter((c) => m.fetched[c] !== today)
    .sort((a, b) => Number(a === BENCHMARK) - Number(b === BENCHMARK) || (m.fetched[a] ?? "").localeCompare(m.fetched[b] ?? ""))
    .slice(0, Math.max(0, left));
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

/** Closes and exchange rates: at most one request per code per day, and only days not stored yet. */
export async function refreshDaily(user: UserData, m: MarketData, keys: Keys, today: string, patch: Patch): Promise<string[]> {
  const problems = new Set<string>();
  const yearAgo = addDays(today, -365);
  const since = (d: Record<string, number> | undefined) => addDays(latest(d)?.day ?? yearAgo, latest(d) ? 1 : 0);

  if (m.fetched.ECB !== today) {
    try {
      const rates = await usdPerEur(addDays(latest(m.usdPerEur)?.day ?? yearAgo, 0));
      patch((x) => ({ ...x, usdPerEur: { ...x.usdPerEur, ...rates }, fetched: { ...x.fetched, ECB: today } }));
    } catch (e) { problems.add(message(e)); }
  }
  if (!keys.eodhd) return [...problems];
  for (const code of due(user, m, today)) {
    patch((x) => ({ ...x, calls: { day: today, n: (x.calls.day === today ? x.calls.n : 0) + 1 } }));
    try {
      const got = await closes(code, since(m.history[code]), keys.eodhd);
      patch((x) => ({ ...x, history: { ...x.history, [code]: { ...x.history[code], ...got } }, fetched: { ...x.fetched, [code]: today } }));
    } catch (e) {
      const p = e instanceof SourceError ? e.problem : "offline";
      problems.add(p === "unknown" || p === "limit" ? `${code}: ${message(e)}` : message(e));
      if (p === "key" || p === "offline") break;
      // Asking again today would only use up another request.
      patch((x) => ({ ...x, fetched: { ...x.fetched, [code]: today } }));
    }
  }
  return [...problems];
}
