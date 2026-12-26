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
    r.status === 401 ? "key" : [402, 403, 429].includes(r.status) ? "limit" : r.status === 404 ? "unknown" : "offline");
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

/** Daily closes, not adjusted for splits. `code` is TICKER.MARKET. */
export async function closes(code: string, from: string, key: string): Promise<Daily> {
  const q = new URLSearchParams({ api_token: key, fmt: "json", period: "d", from });
  const rows = await (await get("EODHD", `https://eodhd.com/api/eod/${encodeURIComponent(code)}?${q}`)).json() as unknown;
  if (!Array.isArray(rows)) throw new SourceError("EODHD", "unknown");
  const out: Daily = {};
  for (const r of rows as { date?: unknown; close?: unknown }[]) if (isDay(r.date) && positive(r.close)) out[r.date] = r.close;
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
