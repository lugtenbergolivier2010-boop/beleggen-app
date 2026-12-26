import { afterEach, describe, expect, it, vi } from "vitest";
import { BENCHMARK } from "../src/calc/series";
import { parseUserData } from "../src/data/backup";
import { minuteOf } from "../src/calc/time";
import { Budget, due, NO_CONNECTION, refreshQuotes, refreshSeries, summary } from "../src/data/refresh";
import { parseEcb } from "../src/data/sources";
import type { MarketData } from "../src/types";
import { eur, market, tx, usd, user } from "./helpers";

afterEach(() => vi.unstubAllGlobals());
const answer = (f: (url: string) => [number, unknown]) => {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => { urls.push(url); const [s, b] = f(url); return new Response(typeof b === "string" ? b : JSON.stringify(b), { status: s }); });
  return urls;
};
const keys = { finnhub: "f", twelve: "t" };
const ecb = "KEY,TIME_PERIOD,OBS_VALUE\nX,2027-01-07,1.1\nX,2027-01-08,\n";

describe("sources", () => {
  it("reads ECB rates and skips empty days", () => expect(parseEcb(ecb)).toEqual({ "2027-01-07": 1.1 }));

  it("asks quotes for US shares still owned and for the world fund", async () => {
    const urls = answer(() => [200, { c: 120, t: 1799400000 }]);
    let m = market({ minutes: { [usd.id]: [[29989999, 119]] } });
    const sold = [tx({ instrumentId: "OLD.US" }), tx({ instrumentId: "OLD.US", type: "sell" })];
    const u = user([tx({}), tx({ instrumentId: usd.id }), ...sold]);
    await refreshQuotes({ ...u, instruments: { ...u.instruments, "OLD.US": { ...usd, id: "OLD.US", ticker: "OLD" } } }, keys, (f) => { m = f(m); });
    expect(urls.map((x) => new URL(x).searchParams.get("symbol"))).toEqual(["AAA", "VT"]);
    expect(m.quotes[usd.id]).toMatchObject({ value: 120, currency: "USD", source: "Finnhub" });
    expect(m.minutes[usd.id]).toEqual([[29989999, 119], [29990000, 120]]);
  });
  it("keeps the last price when a source fails", async () => {
    answer((u) => u.includes("AAA") ? [200, { c: 0, t: 0 }] : [200, { c: 50, t: 1799400000 }]);
    let m = market({ quotes: { [usd.id]: { value: 9, currency: "USD", asOf: "2027-01-07", source: "Finnhub" } } });
    expect(await refreshQuotes(user([tx({ instrumentId: usd.id })]), keys, (f) => { m = f(m); })).toEqual(["AAA: Finnhub does not know this ticker."]);
    expect(m.quotes[usd.id]!.value).toBe(9);
    expect(m.quotes[BENCHMARK]!.value).toBe(50);
  });

  // Saturday 9 January 2027, 10:00 in London. New York last traded until Friday 21:00 UTC.
  const saturday = minuteOf("2027-01-09T10:00:00Z"), friday = minuteOf("2027-01-08T21:00:00Z");
  const bars = (values: object[], currency = "USD") => ({ meta: { currency }, values });
  const own = user([tx({ instrumentId: usd.id, date: "2027-01-07" })]);
  const prices = (u: string): [number, unknown] => u.includes("ecb") ? [200, ecb]
    : u.includes("1min") ? [200, bars([{ datetime: "2027-01-08 20:59:00", close: "61.4" }])] : [200, bars([{ datetime: "2027-01-08", close: "61.5" }])];
  const start = (u: string) => new URL(u).searchParams.get("start_date");

  it("asks each series once, from the last stored price on", async () => {
    const urls = answer(prices);
    let m: MarketData = market({ history: { [usd.id]: { "2027-01-04": 59, "2027-01-08": 60 } } });
    const budget = new Budget(100);
    const go = (u = own, now = saturday) => refreshSeries(u, m, keys, "2027-01-09", now, (f) => { m = f(m); }, budget);
    expect(await go()).toEqual({ problems: [], next: null });
    expect(urls).toHaveLength(5); // rates, then closes and minutes of the share and the fund
    expect(urls[0]).toContain("startPeriod=2026-01-09");
    expect(start(urls[1]!)).toBe("2027-01-08");
    expect(start(urls[3]!)).toBe("2027-01-01 00:00:00");
    expect(m.history[usd.id]).toEqual({ "2027-01-04": 59, "2027-01-08": 61.5 });
    expect(m.minutes[usd.id]).toEqual([[friday, 61.4]]);
    await go();
    expect(urls).toHaveLength(5);
    // An older purchase needs older closes, on the same day.
    await go(user([...own.txs, tx({ instrumentId: usd.id, date: "2026-06-01" })]));
    expect(start(urls.at(-2)!)).toBe("2026-05-25");
  });
  it("fills a gap in the minutes once ten have passed", () => {
    const m = market({ fetched: { "AAA.US minutes": String(minuteOf("2027-01-08T15:00:00Z")), "VT.US minutes": String(friday) } });
    const asks = (time: string) => due(own, m, "2027-01-08", minuteOf(time)).filter((j) => j.kind === "minutes").map((j) => j.code);
    expect(asks("2027-01-08T15:09:00Z")).toEqual([]);
    expect(asks("2027-01-08T15:10:00Z")).toEqual([usd.id]);
    expect(due(own, m, "2027-01-08", minuteOf("2027-01-08T15:01:00Z"), 1).filter((j) => j.kind === "minutes").map((j) => j.code)).toEqual([usd.id]);
  });
  it("needs one sentence for a phone without a connection", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("Load failed"); });
    const quotes = await refreshQuotes(own, keys, () => {}), series = await refreshSeries(own, market(), keys, "2027-01-09", saturday, () => {}, new Budget());
    expect(quotes).toEqual(["Finnhub could not be reached."]);
    expect(summary(quotes)).toEqual(quotes);
    expect(summary([...quotes, ...series.problems, "AAA: Finnhub does not know this ticker."])).toEqual(["AAA: Finnhub does not know this ticker.", NO_CONNECTION]);
  });
  it("stays within the free requests and says when to go on", async () => {
    const urls = answer(prices);
    let m = market();
    const result = await refreshSeries(own, m, keys, "2027-01-09", saturday, (f) => { m = f(m); }, new Budget(3));
    expect(urls.filter((u) => u.includes("twelvedata"))).toHaveLength(3);
    expect(result.problems).toEqual([]);
    expect(result.next).toBeGreaterThan(50_000);
    expect(due(own, m, "2027-01-09", saturday)).toEqual([{ code: BENCHMARK, kind: "minutes" }]);
  });
  it("does not mark a series as read when the limit is reached", async () => {
    answer((u) => u.includes("ecb") ? [200, ecb] : [429, {}]);
    let m = market();
    const result = await refreshSeries(own, m, keys, "2027-01-09", saturday, (f) => { m = f(m); }, new Budget());
    expect(result.problems).toEqual(["Twelve Data has no free requests left for now."]);
    expect(result.next).toBeGreaterThan(50_000);
    expect(Object.keys(m.fetched)).toEqual(["ECB"]);
  });
  it("goes on with the other tickers when one is not free", async () => {
    answer((u) => u.includes("AAA") ? [200, { code: 403, message: "available with a paid plan" }] : prices(u));
    let m = market();
    const result = await refreshSeries(own, m, keys, "2027-01-09", saturday, (f) => { m = f(m); }, new Budget());
    expect(result).toEqual({ problems: ["AAA: Twelve Data does not give this price for free."], next: null });
    expect(m.history[BENCHMARK]).toEqual({ "2027-01-08": 61.5 });
    expect(due(own, m, "2027-01-09", saturday)).toEqual([]);
  });
  it("takes no news for an answer", async () => {
    answer((u) => u.includes("1min") ? [400, { code: 400, message: "No data is available on the specified dates." }] : prices(u));
    let m = market();
    expect((await refreshSeries(own, m, keys, "2027-01-09", saturday, (f) => { m = f(m); }, new Budget())).problems).toEqual([]);
  });
  it("refuses a series in another currency", async () => {
    answer((u) => u.includes("ecb") ? [200, ecb] : [200, bars([{ datetime: "2027-01-08", close: "61" }], "CAD")]);
    let m = market();
    await refreshSeries(own, m, keys, "2027-01-09", saturday, (f) => { m = f(m); }, new Budget());
    expect(m.history).toEqual({});
  });
  it("asks closes before minutes, and only for US listings", () =>
    expect(due(user([tx({}), tx({ instrumentId: usd.id })]), market(), "2027-01-08", saturday).map((j) => `${j.code} ${j.kind}`))
      .toEqual(["AAA.US closes", "VT.US closes", "AAA.US minutes", "VT.US minutes"]));
});

describe("backup", () => {
  const good = { ...user([tx({ price: 10 })]), manual: { [eur.id]: { "2027-01-04": 10 } } };
  it("reads back what was written", () => expect(parseUserData(JSON.stringify(good))).toEqual(good));
  it.each([["no JSON", "x"], ["another file", "{}"],
    ["bad number", JSON.stringify({ ...good, txs: [{ ...good.txs[0], price: "10" }] })],
    ["unknown instrument", JSON.stringify({ ...good, instruments: {} })],
    ["oversold", JSON.stringify({ ...good, txs: [{ ...good.txs[0], type: "sell" }] })]])("rejects %s", (_, s) =>
    expect(() => parseUserData(s)).toThrow());
});
