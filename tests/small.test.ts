import { describe, expect, it } from "vitest";
import { parseNumber } from "../src/calc/number";
import { priceAt, splice, trim } from "../src/calc/tape";
import { addMonths, closeTime, lastTraded, minuteOf, tradingDay, tradingTime, usMarketOpen, valueOn, weekdaysBetween } from "../src/calc/time";
import type { Tape } from "../src/types";

describe("numbers", () => {
  it.each([["1.234,56", 1234.56], ["1,234.56", 1234.56], ["12,5", 12.5], ["12.5", 12.5], ["€ 200", 200], [",5", 0.5]])("%s", (s, n) =>
    expect(parseNumber(s)).toBe(n));
  it.each(["", "abc", "-5", "1e5", "."])("rejects %s", (s) => expect(parseNumber(s)).toBeNull());
});

describe("time", () => {
  it("knows New York hours", () => {
    expect(usMarketOpen(new Date("2027-01-04T14:29:00Z"))).toBe(false);
    expect(usMarketOpen(new Date("2027-01-04T14:30:00Z"))).toBe(true);
    expect(usMarketOpen(new Date("2027-01-04T21:00:00Z"))).toBe(false);
    expect(usMarketOpen(new Date("2027-01-03T16:00:00Z"))).toBe(false);
  });
  it("skips weekends", () => expect(weekdaysBetween("2027-01-08", "2027-01-11")).toBe(1));
  it("looks back at most a week", () => {
    expect(valueOn({ "2027-01-01": 2 }, "2027-01-08")).toBe(2);
    expect(valueOn({ "2027-01-01": 2 }, "2027-01-09")).toBeNull();
  });
  it("stays on the last day of a shorter month", () => {
    expect(addMonths("2027-03-31", -1)).toBe("2027-02-28");
    expect(addMonths("2027-01-15", -12)).toBe("2026-01-15");
  });
});

describe("trading time", () => {
  const at = (iso: string) => tradingTime(minuteOf(iso));
  const friday = closeTime("2027-01-08");
  it("runs from open to close, in winter and in summer", () => {
    expect(at("2027-01-08T14:30:00Z")).toBe(friday - 1);
    expect(at("2027-01-08T17:45:00Z")).toBe(friday - 0.5);
    expect(at("2027-01-08T21:00:00Z")).toBe(friday);
    expect(at("2027-07-09T13:30:00Z")).toBe(closeTime("2027-07-09") - 1);
  });
  it("stands still at night and in the weekend", () => {
    expect(at("2027-01-09T03:00:00Z")).toBe(friday);
    expect(at("2027-01-10T15:00:00Z")).toBe(friday);
    expect(closeTime("2027-01-10")).toBe(friday);
    expect(at("2027-01-11T14:00:00Z")).toBe(friday);
    expect(closeTime("2027-01-11")).toBe(friday + 1);
  });
  it("knows the latest minute New York can have traded", () => {
    const iso = (s: string) => new Date(lastTraded(minuteOf(s)) * 60_000).toISOString().slice(0, 16);
    expect(iso("2027-01-08T15:00:00Z")).toBe("2027-01-08T15:00");
    expect(iso("2027-01-08T23:30:00Z")).toBe("2027-01-08T21:00");
    expect(iso("2027-01-10T12:00:00Z")).toBe("2027-01-08T21:00");
    expect(iso("2027-01-11T08:00:00Z")).toBe("2027-01-08T21:00");
    expect(iso("2027-03-15T08:00:00Z")).toBe("2027-03-12T21:00"); // the clock changed in between
  });
  it("uses the date in New York", () => expect(tradingDay(minuteOf("2027-01-09T03:00:00Z"))).toBe("2027-01-08"));
});

describe("minute prices", () => {
  const session = (day: string): Tape => Array.from({ length: 390 }, (_, i) => [minuteOf(`${day}T14:31:00Z`) + i, i + 1]);
  it("finds the last price at or before a minute", () => {
    const tape: Tape = [[10, 1], [12, 2]];
    expect([9, 10, 11, 12, 99].map((t) => priceAt(tape, t))).toEqual([null, 1, 1, 2, 2]);
    expect(priceAt(undefined, 5)).toBeNull();
  });
  it("puts new prices in place", () => expect(splice([[1, 10], [3, 30]], [[2, 20], [3, 31]])).toEqual([[1, 10], [2, 20], [3, 31]]));
  it("keeps two sessions by the minute and older ones by the half hour", () => {
    const days = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"];
    const kept = trim(days.flatMap(session));
    expect(kept).toHaveLength(13 * 2 + 390 * 2);
    expect(kept.slice(0, 13).map(([, v]) => v)).toEqual(Array.from({ length: 13 }, (_, i) => (i + 1) * 30));
    expect(trim(kept)).toEqual(kept);
  });
});
