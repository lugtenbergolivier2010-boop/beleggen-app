import { describe, expect, it } from "vitest";
import { BENCHMARK, closeSeries, fundPrice, minuteSeries, type Series } from "../src/calc/series";
import { closeTime, minuteOf } from "../src/calc/time";
import { dealsIn, priceSeries, RANGES, rise, riseAt, viewOf, viewsOf, type Range, type View } from "../src/calc/view";
import type { MarketData, Price, Tape } from "../src/types";
import { eur, market, tx, usd, user } from "./helpers";

const none: Series = { points: [], fresh: true };
const quote = (value: number, asOf: string): Price => ({ value, currency: "USD", asOf, source: "test" });
/** Prices for every minute of a session, from `open` rising by `step` a minute. */
const session = (day: string, open: number, step: number): Tape =>
  Array.from({ length: 390 }, (_, i) => [minuteOf(`${day}T14:31:00Z`) + i, open + step * (i + 1)]);
const gain = (v: View | null) => { const m = v!.moments.at(-1)!; return m.main - m.other; };

describe("one range of a chart", () => {
  const history = { [eur.id]: { "2027-01-04": 100, "2027-01-05": 110, "2027-01-06": 110, "2027-01-07": 121 } };

  it("in full, the gap is the total result", () => {
    // 1 at €100 + €1 fee, dividend €5, half sold at €110, now €121.
    const u = user([tx({ price: 100, fee: 1 }), tx({ type: "dividend", date: "2027-01-05", price: 5 }), tx({ type: "sell", date: "2027-01-06", qty: 0.5, price: 110 })]);
    const v = viewOf(none, closeSeries(u, market({ history }), "2027-01-07"), "all")!;
    expect(v.fresh).toBe(true);
    expect(v.moments[0]!.other).toBeCloseTo(101);
    expect(gain(v)).toBeCloseTo(60.5 + 55 + 5 - 101);
    expect(v.moments.at(-1)!.money).toBeCloseTo(101);
  });
  it("in part, it starts level and leaves deposits out of the gain", () => {
    const h = { [eur.id]: { "2027-01-04": 50, "2027-02-08": 100, "2027-02-09": 100, "2027-03-08": 110, "2027-03-09": 110 } };
    const u = { ...user([tx({ price: 50 }), tx({ date: "2027-03-08", qty: 1, price: 105 })]) };
    const v = viewOf(none, closeSeries(u, market({ history: h }), "2027-03-09"), "month")!;
    expect(v.moments[0]).toMatchObject({ at: "2027-02-09", main: 100, other: 100 });
    expect(gain(v)).toBeCloseTo(220 - 100 - 105);
    expect(v.moments.at(-1)!.money).toBeCloseTo(205);
  });
  it("draws what prices did, so a deposit leaves no step", () => {
    const u = user([tx({ price: 100 }), tx({ date: "2027-01-06", qty: 9, price: 110 }), tx({ type: "sell", date: "2027-01-07", qty: 5, price: 121 })]);
    const v = viewOf(none, closeSeries(u, market({ history }), "2027-01-07"), "all")!;
    expect(v.moments.map((m) => m.main)).toEqual([100, 110, 1100, 605]);
    expect(v.moments.map((m) => rise(m, "main"))).toEqual([0, 10, 10, 120]);
    expect(v.moments.map((m) => rise(m, "other"))).toEqual([0, 0, 0, 0]);
    expect(riseAt(v, closeTime("2027-01-06") + 0.5, "main")).toBeCloseTo(65);
    expect(riseAt(v, 0, "main")).toBe(0);
    expect(dealsIn(v, u.txs)).toEqual([
      { x: closeTime("2027-01-04"), type: "buy", eur: 100 }, { x: closeTime("2027-01-06"), type: "buy", eur: 990 }, { x: closeTime("2027-01-07"), type: "sell", eur: 605 }]);
  });
  it("only calls it a week when it is about a week", () => {
    const typed = (days: Record<string, number>, now: string) => RANGES.filter((r) => viewOf(none, priceSeries(days, { value: 9, currency: "EUR", asOf: now, source: "test" }), r));
    expect(typed({ "2027-01-05": 8, "2027-02-15": 9 }, "2027-02-15")).toEqual(["month", "year", "all"]);
    expect(typed({ "2027-02-08": 8 }, "2027-02-15")).toEqual(["week", "month", "year", "all"]);
  });
  it("puts the same money in the world fund", () => {
    const m = market({ history: { ...history, [BENCHMARK]: { "2027-01-04": 50, "2027-01-05": 50, "2027-01-06": 55, "2027-01-07": 55 } },
      usdPerEur: { "2027-01-04": 1, "2027-01-05": 1, "2027-01-06": 1, "2027-01-07": 1.1 } });
    const u = user([tx({ price: 100 }), tx({ date: "2027-01-06", qty: 9, price: 110 })]);
    const go = (x: MarketData) => viewOf(none, closeSeries(u, x, "2027-01-07"), "all", (p, last) => fundPrice(x, p, last));
    expect(go(m)!.moments.at(-1)!.other).toBeCloseTo(20 * 50);
    expect(go(market({ history }))).toBeNull();
  });
  it("keeps the total when it leaves out days", () => {
    const long: Record<string, number> = {};
    for (let i = 0; i < 1200; i++) long[new Date(Date.UTC(2023, 0, 2 + i)).toISOString().slice(0, 10)] = 100 + i / 10;
    const u = user(Array.from({ length: 40 }, (_, i) => tx({ date: `202${3 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-15`, price: 100 })));
    const s = closeSeries(u, market({ history: { [eur.id]: long } }), "2026-04-16"), v = viewOf(none, s, "all")!;
    expect(s.points.length).toBeGreaterThan(800);
    expect(v.moments.length).toBeLessThan(345);
    expect(v.moments.at(-1)!.other).toBeCloseTo(4000);
    expect(v.moments.at(-1)!.main).toBeCloseTo(s.points.at(-1)!.value);
  });
  it("needs two moments", () => {
    const s = closeSeries(user([tx({ price: 100 })]), market({ history: { [eur.id]: { "2027-01-04": 100 } } }), "2027-01-04");
    expect(RANGES.map((r) => viewOf(none, s, r))).toEqual(RANGES.map(() => null));
  });
});

describe("within the day", () => {
  // Thursday closes at 119.5, Friday rises 0.1 a minute, and it is an hour and a half after opening.
  const now = "2027-01-08T16:00:00Z";
  const m = market({
    history: { [usd.id]: { "2027-01-06": 100, "2027-01-07": 119.5 } },
    minutes: { [usd.id]: [...session("2027-01-06", 90, 0.05), ...session("2027-01-07", 100, 0.05), ...session("2027-01-08", 120, 0.1).slice(0, 90)] },
    quotes: { [usd.id]: quote(129, now) },
    usdPerEur: { "2027-01-05": 1, "2027-01-06": 1, "2027-01-07": 1, "2027-01-08": 1 },
  });
  const u = user([tx({ instrumentId: usd.id, date: "2027-01-05", price: 80 })]);
  const minute = minuteSeries(u, m, "2027-01-08"), close = closeSeries(u, m, "2027-01-08");
  const see = (r: Range) => viewOf(minute, close, r)!;

  it("ends with the total shown elsewhere", () => {
    for (const r of RANGES) expect(see(r).moments.at(-1)).toMatchObject({ at: now, main: 129 });
  });
  it("is not moved to the end of the day by a price typed in today", () => {
    const both = { ...user([...u.txs, tx({ date: "2027-01-05", price: 50 })]), manual: { [eur.id]: { "2027-01-05": 50, "2027-01-08": 60 } } };
    for (const s of [minuteSeries(both, m, "2027-01-08"), closeSeries(both, m, "2027-01-08")]) expect(s.points.at(-1)).toMatchObject({ at: now, value: 189 });
    expect(viewOf(minuteSeries(both, m, "2027-01-08"), none, "hour")!.moments).toHaveLength(61);
  });
  it("an hour is sixty minutes of trading", () => {
    const v = see("hour").moments;
    expect(v).toHaveLength(61);
    expect(v[0]).toMatchObject({ at: "2027-01-08T15:00:00.000Z" });
    expect(gain(see("hour"))).toBeCloseTo(6);
  });
  it("a day starts at the close before it", () => {
    const v = see("day").moments;
    expect(v[0]).toMatchObject({ at: "2027-01-07T21:00:00.000Z", main: 119.5 });
    expect(v).toHaveLength(1 + 90 / 5);
    expect(gain(see("day"))).toBeCloseTo(9.5);
  });
  it("a week goes by the half hour", () => {
    const v = see("week").moments;
    expect(v[0]!.at.slice(0, 10)).toBe("2027-01-06");
    expect(v.length).toBeLessThan(40);
    expect(v.at(-1)!.x - v[0]!.x).toBeLessThan(5);
  });
  it("longer ranges use closes", () => expect(see("month").moments.map((p) => p.at)).toEqual(["2027-01-06", "2027-01-07", now]));

  it("counts a purchase from the start of its day", () => {
    const two = user([...u.txs, tx({ instrumentId: usd.id, date: "2027-01-08", price: 125 })]);
    const v = viewOf(minuteSeries(two, m, "2027-01-08"), none, "day")!;
    expect(v.moments[0]!.main).toBeCloseTo(119.5);
    expect(gain(v)).toBeCloseTo(258 - 119.5 - 125);
  });
  it("marks a purchase where its day opens", () => {
    const two = user([...u.txs, tx({ instrumentId: usd.id, date: "2027-01-08", price: 125 })]);
    const v = viewOf(minuteSeries(two, m, "2027-01-08"), none, "week")!;
    expect(dealsIn(v, two.txs)).toEqual([{ x: closeTime("2027-01-07"), type: "buy", eur: 125 }]);
  });
  it("starts with the first purchase when that was this week", () => {
    const s = minuteSeries(user([tx({ instrumentId: usd.id, date: "2027-01-08", price: 125 })]), m, "2027-01-08");
    expect(s.fresh).toBe(true);
    const first = viewOf(s, none, "week")!;
    expect(gain(first)).toBeCloseTo(4);
    expect(first.moments).toHaveLength(1 + 90 / 5); // so far it is only a day, which is drawn as finely as one
  });
  it("shows the first day in every longer range too", () => {
    const u1 = user([tx({ instrumentId: usd.id, date: "2027-01-08", price: 125 })]);
    const v = viewsOf(minuteSeries(u1, m, "2027-01-08"), closeSeries(u1, m, "2027-01-08"));
    for (const r of ["week", "month", "year", "all"] as const) expect(gain(v[r])).toBeCloseTo(4);
    const older = viewsOf(minute, close);
    expect(older.month!.moments).toEqual(see("month").moments); // with closes, those are used
    expect(viewsOf(none, closeSeries(u1, m, "2027-01-08")).all).toBeNull();
  });
  it("draws nothing within the day while the prices of a share are missing", () => {
    const more = user([...u.txs, tx({ instrumentId: "BBB.US", date: "2027-01-05", price: 10 })]);
    more.instruments["BBB.US"] = { ...usd, id: "BBB.US", ticker: "BBB" };
    const some = { ...m, quotes: { ...m.quotes, "BBB.US": quote(11, now) }, history: { ...m.history, "BBB.US": { "2027-01-05": 10, "2027-01-07": 10 } } };
    const s = minuteSeries(more, some, "2027-01-08");
    expect(s.points).toEqual([]);
    expect(viewOf(s, closeSeries(more, some, "2027-01-08"), "day")).toBeNull();
    expect(viewOf(s, closeSeries(more, some, "2027-01-08"), "week")).not.toBeNull();
  });
  it("follows the fund within the day too", () => {
    const fund = { ...m, minutes: { ...m.minutes, [BENCHMARK]: [...session("2027-01-07", 50, 0), ...session("2027-01-08", 55, 0).slice(0, 90)] as Tape } };
    const v = viewOf(minute, close, "day", (p, last) => fundPrice(fund, p, last))!;
    expect(v.moments.at(-1)!.other).toBeCloseTo(119.5 * 1.1);
  });
});

describe("price of one share", () => {
  it("ends with the current price", () => {
    const s = priceSeries({ "2027-01-06": 10, "2027-01-07": 11, "2027-01-08": 12 }, quote(13, "2027-01-08T16:00:00Z"));
    expect(s.points.map((p) => p.value)).toEqual([10, 11, 13]);
    expect(viewOf(none, s, "year")!.moments[0]).toMatchObject({ x: closeTime("2027-01-06"), other: 10 });
  });
});
