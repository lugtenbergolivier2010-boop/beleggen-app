import { minuteOf, isoMinute } from "../calc/time";
import type { Daily, Price, Tape } from "../types";

export type Problem = "key" | "limit" | "plan" | "unknown" | "offline";
export class SourceError extends Error {
  constructor(public source: string, public problem: Problem) { super(`${source}: ${problem}`); }
  /** The trouble is with this one ticker, others may still load. */
  get single() { return this.problem === "unknown" || this.problem === "plan"; }
}

const explain: Record<Problem, string> = {
  key: "does not accept your key. Copy it again in Settings.",
  limit: "has no free requests left for now.",
  plan: "does not give this price for free.",
  unknown: "does not know this ticker.",
  offline: "could not be reached.",
};
/** What went wrong, in a sentence for on screen. */
export function message(e: unknown, ticker: string): string {
  if (!(e instanceof SourceError)) return "Something went wrong while reading prices.";
  return `${e.single ? `${ticker}: ` : ""}${e.source} ${explain[e.problem]}`;
}

export const unreachable = (sentence: string) => sentence.endsWith(explain.offline);

const problemOf = (status: number): Problem =>
  status === 401 ? "key" : status === 429 ? "limit" : status === 402 || status === 403 ? "plan" : status === 400 || status === 404 ? "unknown" : "offline";

async function get(source: string, url: string): Promise<Response> {
  try { return await fetch(url); } catch { throw new SourceError(source, "offline"); }
}
async function good(source: string, url: string): Promise<Response> {
  const r = await get(source, url);
  if (!r.ok) throw new SourceError(source, problemOf(r.status));
  return r;
}

const positive = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isTime = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s);

/** Current price of a US-listed share. Finnhub answers 0 for tickers it does not know. */
export async function usQuote(ticker: string, key: string): Promise<Price> {
  const q = new URLSearchParams({ symbol: ticker, token: key });
  const j = await (await good("Finnhub", `https://finnhub.io/api/v1/quote?${q}`)).json() as { c?: unknown; t?: unknown };
  if (!positive(j.c) || !positive(j.t)) throw new SourceError("Finnhub", "unknown");
  return { value: j.c, currency: "USD", asOf: new Date(j.t * 1000).toISOString(), source: "Finnhub" };
}

interface Bars { meta?: { currency?: unknown }; values?: { datetime?: unknown; close?: unknown }[]; code?: unknown; message?: unknown }

async function bars(ticker: string, key: string, ask: Record<string, string>): Promise<[time: unknown, close: number][]> {
  const q = new URLSearchParams({ symbol: ticker, order: "asc", outputsize: "5000", ...ask, apikey: key });
  const r = await get("Twelve Data", `https://api.twelvedata.com/time_series?${q}`);
  const j = await r.json().catch(() => ({})) as Bars;
  const status = !r.ok ? r.status : typeof j.code === "number" ? j.code : 200;
  // Nothing traded since the last time is an answer, not a mistake.
  if (status === 400 && /no data is available/i.test(String(j.message))) return [];
  if (status !== 200) throw new SourceError("Twelve Data", problemOf(status));
  if (j.meta?.currency !== "USD" || !Array.isArray(j.values)) throw new SourceError("Twelve Data", "unknown");
  return j.values.map((v) => [v.datetime, Number(v.close)]);
}

/** Daily closes in New York from `from` on. Splits are left as they were, or worked into older prices. */
export async function closes(ticker: string, from: string, key: string, adjust: "none" | "splits" = "none"): Promise<Daily> {
  const out: Daily = {};
  for (const [day, close] of await bars(ticker, key, { interval: "1day", adjust, start_date: from })) if (isDay(day) && positive(close)) out[day] = close;
  return out;
}

/** Prices for each minute traded in New York since `from`. */
export async function minutes(ticker: string, from: number, key: string): Promise<Tape> {
  const start = isoMinute(from).slice(0, 19).replace("T", " ");
  const out: Tape = [];
  for (const [time, close] of await bars(ticker, key, { interval: "1min", adjust: "none", timezone: "UTC", start_date: start }))
    // A bar carries the time it starts, its close is a minute later.
    if (isTime(time) && positive(close)) out.push([minuteOf(`${time.replace(" ", "T")}Z`) + 1, close]);
  return out;
}

/** ECB reference rates, dollars per euro. */
export async function usdPerEur(from: string): Promise<Daily> {
  const q = new URLSearchParams({ format: "csvdata", startPeriod: from, detail: "dataonly" });
  return parseEcb(await (await good("ECB", `https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?${q}`)).text());
}

export function parseEcb(csv: string): Daily {
  const [head = "", ...rows] = csv.trim().split(/\r?\n/);
  const cols = head.split(",");
  const day = cols.indexOf("TIME_PERIOD"), value = cols.indexOf("OBS_VALUE");
  const out: Daily = {};
  for (const row of rows) {
    const cells = row.split(",");
    const v = Number(cells[value]);
    if (isDay(cells[day]) && positive(v)) out[cells[day]] = v;
  }
  return out;
}
