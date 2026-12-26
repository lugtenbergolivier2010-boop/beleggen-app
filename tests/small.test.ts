import { describe, expect, it } from "vitest";
import { parseNumber } from "../src/calc/number";
import { usMarketOpen, valueOn, weekdaysBetween } from "../src/calc/time";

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
});
