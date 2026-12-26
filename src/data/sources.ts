import type { Daily, Price } from "../types";

export type Problem = "key" | "limit" | "unknown" | "offline";
export class SourceError extends Error {
  constructor(public source: string, public problem: Problem) { super(`${source}: ${problem}`); }
}

const explain: Record<Problem, string> = {
  key: "does not accept your key. Check it in Settings.",
  limit: "has no free requests left for now, or this price is not in the free plan.",
  unknown: "does not know this ticker.",
  offline: "could not be reached.",
};
export const message = (e: unknown): string =>
  e instanceof SourceError ? `${e.source} ${explain[e.problem]}` : "Something went wrong while reading prices.";

async function get(source: string, url: string): Promise<Response> {
  let r: Response;
  try { r = await fetch(url); } catch { throw new SourceError(source, "offline"); }
  if (r.ok) return r;
  throw new SourceError(source,
    r.status === 401 ? "key" : [402, 403, 429].includes(r.status) ? "limit" : [400, 404].includes(r.status) ? "unknown" : "offline");
}

const positive = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Current price of a US-listed share. Finnhub answers 0 for tickers it does not know. */
export async function usQuote(ticker: string, key: string): Promise<Price> {
  const q = new URLSearchParams({ symbol: ticker, token: key });
  const j = await (await get("Finnhub", `https://finnhub.io/api/v1/quote?${q}`)).json() as { c?: unknown; t?: unknown };
  if (!positive(j.c) || !positive(j.t)) throw new SourceError("Finnhub", "unknown");
  return { value: j.c, currency: "USD", asOf: new Date(j.t * 1000).toISOString(), source: "Finnhub" };
}

/** Daily closes in New York from `from` on, not adjusted for splits. */
export async function closes(ticker: string, from: string, key: string): Promise<Daily> {
  const q = new URLSearchParams({ symbol: ticker, interval: "1day", adjust: "none", order: "asc", start_date: from, outputsize: "5000", apikey: key });
  const j = await (await get("Twelve Data", `https://api.twelvedata.com/time_series?${q}`)).json() as
    { meta?: { currency?: unknown }; values?: { datetime?: unknown; close?: unknown }[] };
  if (j.meta?.currency !== "USD" || !Array.isArray(j.values)) throw new SourceError("Twelve Data", "unknown");
  const out: Daily = {};
  for (const r of j.values) if (isDay(r.datetime) && positive(Number(r.close))) out[r.datetime] = Number(r.close);
  return out;
}

/** ECB reference rates, dollars per euro. */
export async function usdPerEur(from: string): Promise<Daily> {
  const q = new URLSearchParams({ format: "csvdata", startPeriod: from, detail: "dataonly" });
  return parseEcb(await (await get("ECB", `https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?${q}`)).text());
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
