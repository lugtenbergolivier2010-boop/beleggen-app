import type { Daily, Keys, MarketData, Price, UserData } from "../types";
import { BENCHMARK } from "../calc/series";
import { position } from "../calc/position";
import { splice, trim } from "../calc/tape";
import { addDays, lastTraded, minuteOf, tradingDay } from "../calc/time";
import { closes, message, minutes, SourceError, unreachable, usdPerEur, usQuote } from "./sources";

type Patch = (f: (m: MarketData) => MarketData) => void;

export const held = (user: UserData): string[] => Object.keys(user.instruments)
  .filter((id) => position(user.txs.filter((t) => t.instrumentId === id)).qty > 0);

const inUs = (user: UserData, id: string) => user.instruments[id]?.market === "US" && id !== BENCHMARK;
const tickerOf = (id: string) => id.slice(0, -".US".length);

/** Current US prices of what is held, and of the world fund to compare with. */
export async function refreshQuotes(user: UserData, keys: Keys, patch: Patch): Promise<string[]> {
  const own = held(user);
  if (!keys.finnhub || own.length === 0) return [];
  const problems = new Set<string>(), quotes: Record<string, Price> = {};
  await Promise.all([...own.filter((id) => inUs(user, id)), BENCHMARK].map(async (id) => {
    try { quotes[id] = await usQuote(tickerOf(id), keys.finnhub); } catch (e) { problems.add(message(e, tickerOf(id))); }
  }));
  patch((m) => {
    const tapes = { ...m.minutes };
    for (const [id, q] of Object.entries(quotes)) tapes[id] = trim(splice(tapes[id] ?? [], [[minuteOf(q.asOf), q.value]]));
    return { ...m, quotes: { ...m.quotes, ...quotes }, minutes: tapes };
  });
  return [...problems];
}

const firstDate = (user: UserData) => user.txs.map((t) => t.date).sort()[0];
/** First day closes are needed from: a week before the first transaction. */
const startFor = (user: UserData, today: string) => addDays(firstDate(user) ?? today, -7);

/** Asks again on a new day, or when an earlier transaction needs older prices. */
const stamp = (from: string, today: string) => `${today} from ${from}`;

/** Where to continue: at the last stored day, which may have been unfinished, or from the start. */
function since(stored: Daily | undefined, from: string): string {
  const days = Object.keys(stored ?? {}).sort();
  return days.length > 0 && days[0]! <= addDays(from, 7) ? days.at(-1)! : from;
}

/** Days of minute prices to ask for the first time: enough for the past five sessions. */
const LOOK_BACK = 8;
/** Trading minutes to let pass before asking for a gap to be filled. */
const PAUSE = 10;
const askedMinutes = (code: string) => `${code} minutes`;

export interface Job { code: string; kind: "closes" | "minutes" }

/** Series still to ask for at Twelve Data: closes first, then minutes, and the world fund after what is owned. */
export function due(user: UserData, m: MarketData, today: string, now: number, pause = PAUSE): Job[] {
  if (user.txs.length === 0) return [];
  const own = [...new Set(user.txs.map((t) => t.instrumentId))].filter((id) => inUs(user, id));
  const recent = new Set([...held(user), ...user.txs.filter((t) => t.date >= addDays(today, -LOOK_BACK)).map((t) => t.instrumentId)]);
  const done = stamp(startFor(user, today), today), until = lastTraded(now);
  return [
    ...[...own, BENCHMARK].filter((c) => m.fetched[c] !== done).map((code) => ({ code, kind: "closes" as const })),
    ...[...own.filter((c) => recent.has(c)), BENCHMARK].filter((c) => until - Number(m.fetched[askedMinutes(c)] ?? 0) >= pause)
      .map((code) => ({ code, kind: "minutes" as const })),
  ];
}

/** Free requests a minute at Twelve Data, counted over the past minute. */
export class Budget {
  private asked: number[] = [];
  constructor(private most = 8, private window = 61_000) {}
  private get used() { return (this.asked = this.asked.filter((t) => Date.now() - t < this.window)); }
  take(): boolean { return this.used.length < this.most && !!this.asked.push(Date.now()); }
  /** The site says it is spent, whatever was counted here. */
  empty() { this.asked = Array.from({ length: this.most }, () => Date.now()); }
  /** Milliseconds until there is room again. */
  get wait(): number { const u = this.used; return u.length < this.most ? 0 : u[0]! + this.window - Date.now(); }
}
export const shared = new Budget();

export const NO_CONNECTION = "No connection. These are the last known prices.";
/** Several sources out of reach at once means that the phone is offline, which needs only one sentence. */
export function summary(problems: string[]): string[] {
  const all = [...new Set(problems)], near = all.filter((t) => !unreachable(t));
  return all.length - near.length > 1 ? [...near, NO_CONNECTION] : all;
}

export interface Result { problems: string[]; /** Milliseconds after which the rest can be asked, or null when there is no rest. */ next: number | null }

/** Tries each key with one small request: empty when it works, else what is wrong. */
export async function tryKeys(keys: Keys, today: string): Promise<Record<keyof Keys, string>> {
  const ask = async (run: () => Promise<unknown>) => { try { await run(); return ""; } catch (e) { return message(e, "VT"); } };
  const [finnhub, twelve] = await Promise.all([
    keys.finnhub ? ask(() => usQuote("VT", keys.finnhub)) : "",
    keys.twelve ? ask(() => { shared.take(); return closes("VT", addDays(today, -7), keys.twelve); }) : "",
  ]);
  return { finnhub, twelve };
}

/** Exchange rates, closes and minute prices, as far as the free requests go. */
export async function refreshSeries(user: UserData, m: MarketData, keys: Keys, today: string, now: number, patch: Patch, budget = shared, pause = PAUSE): Promise<Result> {
  const problems = new Set<string>();
  const from = startFor(user, today), done = stamp(from, today);
  // A year of rates at least, so the form can fill one in for an older purchase.
  const ratesFrom = [from, addDays(today, -365)].sort()[0]!;
  // The ECB publishes around 16:00 in Frankfurt, so it is asked once before and once after that.
  const rated = `${done}${now % 1440 >= 15 * 60 + 5 ? ", second" : ""}`;

  const rates = async () => {
    if (m.fetched.ECB === rated) return;
    try {
      const got = await usdPerEur(since(m.usdPerEur, ratesFrom));
      patch((x) => ({ ...x, usdPerEur: { ...x.usdPerEur, ...got }, fetched: { ...x.fetched, ECB: rated } }));
    } catch (e) { problems.add(message(e, "")); }
  };
  const run = async ({ code, kind }: Job) => {
    if (kind === "closes") {
      const got = await closes(tickerOf(code), since(m.history[code], from), keys.twelve);
      return (x: MarketData): MarketData => ({ ...x, history: { ...x.history, [code]: { ...x.history[code], ...got } } });
    }
    const start = Math.max(minuteOf(`${addDays(tradingDay(now), -LOOK_BACK)}T00:00:00Z`), Number(m.fetched[askedMinutes(code)] ?? 0) - 2);
    const got = await minutes(tickerOf(code), start, keys.twelve);
    return (x: MarketData): MarketData => ({ ...x, minutes: { ...x.minutes, [code]: trim(splice(x.minutes[code] ?? [], got)) } });
  };

  const waiting = rates(); // slow at times, so the closes do not wait for it
  let next: number | null = null;
  for (const job of keys.twelve ? due(user, m, today, now, pause) : []) {
    if (!budget.take()) { next = budget.wait; break; }
    const asked = (until: number) => (x: MarketData): MarketData => ({ ...x,
      fetched: { ...x.fetched, ...(job.kind === "closes" ? { [job.code]: done } : { [askedMinutes(job.code)]: String(until) }) } });
    try {
      const add = await run(job);
      patch((x) => asked(lastTraded(now))(add(x)));
    } catch (e) {
      problems.add(message(e, tickerOf(job.code)));
      if (e instanceof SourceError && e.single) { patch(asked(now + 1440)); continue; } // the answer will be the same all day
      if (e instanceof SourceError && e.problem === "limit") { budget.empty(); next = budget.wait; }
      break;
    }
  }
  await waiting;
  return { problems: [...problems], next };
}
