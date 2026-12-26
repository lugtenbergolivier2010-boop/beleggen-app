import { describe, expect, it } from "vitest";
import { portfolio } from "../src/calc/portfolio";
import { closeSeries, timeWeightedReturn } from "../src/calc/series";
import { minuteOf } from "../src/calc/time";
import type { MarketData, UserData } from "../src/types";
import { eur, market, tx, usd, user } from "./helpers";

const quote = (value: number, asOf = "2027-01-08", currency: "EUR" | "USD" = "USD") => ({ value, currency, asOf, source: "test" });

describe("portfolio", () => {
  it("separates the dollar effect from the price", () => {
    // 1 share, $110 at 1.10 = €100. Now $120 at 1.20 = €100: price +, dollar -.
    const p = portfolio(user([tx({ instrumentId: usd.id, price: 110, fx: 1.1 })]),
      market({ quotes: { [usd.id]: quote(120) }, usdPerEur: { "2027-01-08": 1.2 } }), "2027-01-08");
    expect(p.unrealized).toBeCloseTo(0);
    expect(p.fxEffect).toBeCloseTo(100 - 120 / 1.1);
  });
  it("never counts a missing price as zero", () => {
    const p = portfolio(user([tx({ price: 50 }), tx({ instrumentId: usd.id, price: 110, fx: 1.1 })]),
      market({ history: { [eur.id]: { "2027-01-08": 60 } } }), "2027-01-08");
    expect(p.value).toBeCloseTo(60);
    expect(p.gain).toBeCloseTo(10);
    expect(p.missing.map((h) => h.instrument.id)).toEqual([usd.id]);
    expect(p.missing[0]!.flags).toEqual(["no price", "no exchange rate"]);
  });
  it("has no total when nothing has a price", () => {
    expect(portfolio(user([tx({ price: 50 })]), market(), "2027-01-08").value).toBeNull();
  });
  it("flags a price older than 5 weekdays", () => {
    const at = (today: string) => portfolio(user([tx({ price: 50 })]), market({ history: { [eur.id]: { "2027-01-08": 60 } } }), today).open[0]!.flags;
    expect(at("2027-01-15")).toEqual([]);
    expect(at("2027-01-18")).toEqual(["old price"]);
  });
  it("gives a price entered by hand a month", () => {
    const at = (today: string) => portfolio({ ...user([tx({ price: 50 })]), manual: { [eur.id]: { "2027-01-08": 60 } } }, market(), today).open[0]!.flags;
    expect(at("2027-02-08")).toEqual(["price entered by you"]);
    expect(at("2027-02-09")).toEqual(["old price", "price entered by you"]);
  });
  it("takes the last minute price over the close of the same day, and a later day over both", () => {
    const u = user([tx({ instrumentId: usd.id, price: 50, fx: 1 })]);
    const m = market({ history: { [usd.id]: { "2027-01-08": 60 } }, minutes: { [usd.id]: [[minuteOf("2027-01-08T16:00:00Z"), 61]] }, usdPerEur: { "2027-01-08": 1 } });
    const price = (manual: UserData["manual"]) => portfolio({ ...u, manual }, m, "2027-01-09").open[0]!.price;
    expect(price({ [usd.id]: { "2027-01-08": 99 } })).toMatchObject({ value: 61, asOf: "2027-01-08T16:00:00.000Z", source: "Twelve Data" });
    expect(price({ [usd.id]: { "2027-01-09": 62 } })).toMatchObject({ value: 62, source: "Entered by you" });
  });
  it("keeps the result of a position that was sold", () => {
    const p = portfolio(user([tx({ price: 50 }), tx({ type: "sell", date: "2027-01-05", price: 55 })]), market(), "2027-01-08");
    expect(p).toMatchObject({ value: 0, gain: 5, missing: [] });
    expect(p.closed).toHaveLength(1);
  });
});

describe("value over time", () => {
  const history = { [eur.id]: { "2027-01-04": 100, "2027-01-05": 110, "2027-01-06": 110, "2027-01-07": 121 } };
  const txs = [tx({ price: 100 }), tx({ date: "2027-01-06", qty: 9, price: 110 })];
  const closes = (u: UserData, m: MarketData, today: string) => closeSeries(u, m, today).points;

  it("a deposit is not a return", () => {
    const points = closes(user(txs), market({ history }), "2027-01-07");
    expect(points.map((p) => p.value)).toEqual([100, 110, 1100, 1210]);
    expect(timeWeightedReturn(points)).toBeCloseTo(0.21);
  });
  it("a dividend and a fee do count", () => {
    const points = closes(user([tx({ price: 100, fee: 1 }), tx({ type: "dividend", date: "2027-01-05", price: 5 })]), market({ history }), "2027-01-07");
    expect(timeWeightedReturn(points)).toBeCloseTo((100 / 101) * (115 / 100) * (121 / 110) - 1);
  });
  it("leaves out days without a price and carries their deposits forward", () => {
    const points = closes(user([tx({ price: 100, date: "2027-01-01" })]), market({ history }), "2027-01-05");
    expect(points[0]).toMatchObject({ at: "2027-01-04", inflow: 100 });
  });
  it("uses a price entered by hand for a month", () => {
    const u = { ...user([tx({ price: 100 })]), manual: { [eur.id]: { "2027-01-04": 100, "2027-02-10": 104 } } };
    const points = closes(u, market(), "2027-02-10");
    expect(points.at(-1)).toMatchObject({ at: "2027-02-10", value: 104 });
    expect(points.some((p) => p.at === "2027-02-04")).toBe(true);
    expect(points.some((p) => p.at === "2027-02-05")).toBe(false);
  });
  it("ends at the time of the last price, with everything bought since", () => {
    // Saturday: the last price is Friday's, a purchase on Friday counts in the last point.
    const u = user([tx({ price: 100 }), tx({ date: "2027-01-08", qty: 1, price: 120 })]);
    const points = closes(u, market({ history: { [eur.id]: { ...history[eur.id], "2027-01-08": 120 } } }), "2027-01-09");
    expect(points.map((p) => p.at)).toEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]);
    expect(points.at(-1)).toMatchObject({ value: 240, inflow: 120 });
  });
});
