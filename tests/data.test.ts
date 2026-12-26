import { afterEach, describe, expect, it, vi } from "vitest";
import { BENCHMARK } from "../src/calc/series";
import { parseUserData } from "../src/data/backup";
import { due, refreshDaily, refreshQuotes } from "../src/data/refresh";
import { parseEcb } from "../src/data/sources";
import type { MarketData } from "../src/types";
import { eur, market, tx, usd, user } from "./helpers";

afterEach(() => vi.unstubAllGlobals());
const answer = (f: (url: string) => [number, unknown]) => {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => { urls.push(url); const [s, b] = f(url); return new Response(typeof b === "string" ? b : JSON.stringify(b), { status: s }); });
  return urls;
};
const keys = { finnhub: "f", eodhd: "e" };
const ecb = "KEY,TIME_PERIOD,OBS_VALUE\nX,2027-01-07,1.1\nX,2027-01-08,\n";

describe("sources", () => {
  it("reads ECB rates and skips empty days", () => expect(parseEcb(ecb)).toEqual({ "2027-01-07": 1.1 }));

  it("asks quotes only for US shares still owned", async () => {
    const urls = answer(() => [200, { c: 120, t: 1799400000 }]);
    let m = market();
    await refreshQuotes(user([tx({}), tx({ instrumentId: usd.id })]), keys, (f) => { m = f(m); });
    expect(urls).toHaveLength(1);
    expect(m.quotes[usd.id]).toMatchObject({ value: 120, currency: "USD", source: "Finnhub" });
  });
  it("keeps the last price when a source fails", async () => {
    answer(() => [200, { c: 0, t: 0 }]);
    const patch = vi.fn();
    expect(await refreshQuotes(user([tx({ instrumentId: usd.id })]), keys, patch)).toEqual(["AAA: Finnhub does not know this ticker."]);
    expect(patch).not.toHaveBeenCalled();
  });
  it("requests each history once a day and only what is new", async () => {
    const urls = answer((u) => u.includes("ecb") ? [200, ecb] : [200, [{ date: "2027-01-08", close: 61 }]]);
    let m: MarketData = market({ history: { [eur.id]: { "2027-01-07": 60 } } });
    const go = () => refreshDaily(user([tx({})]), m, keys, "2027-01-09", (f) => { m = f(m); });
    expect(await go()).toEqual([]);
    expect(urls).toHaveLength(3);
    expect(urls[1]).toContain("from=2027-01-08");
    expect(m.history[eur.id]).toEqual({ "2027-01-07": 60, "2027-01-08": 61 });
    await go();
    expect(urls).toHaveLength(3);
  });
  it("stays within 20 requests, own holdings before the world fund", () => {
    const u = user([tx({}), tx({ instrumentId: usd.id })]);
    expect(due(u, market({ fetched: { [eur.id]: "2027-01-07" } }), "2027-01-08")).toEqual([usd.id, eur.id, BENCHMARK]);
    expect(due(u, market({ calls: { day: "2027-01-08", n: 19 } }), "2027-01-08")).toHaveLength(1);
    expect(due(u, market({ calls: { day: "2027-01-08", n: 20 } }), "2027-01-08")).toEqual([]);
  });
});

describe("backup", () => {
  const good = user([tx({ price: 10 })]);
  it("reads back what was written", () => expect(parseUserData(JSON.stringify(good))).toEqual(good));
  it.each([["no JSON", "x"], ["another file", "{}"],
    ["bad number", JSON.stringify({ ...good, txs: [{ ...good.txs[0], price: "10" }] })],
    ["unknown instrument", JSON.stringify({ ...good, instruments: {} })],
    ["oversold", JSON.stringify({ ...good, txs: [{ ...good.txs[0], type: "sell" }] })]])("rejects %s", (_, s) =>
    expect(() => parseUserData(s)).toThrow());
});
