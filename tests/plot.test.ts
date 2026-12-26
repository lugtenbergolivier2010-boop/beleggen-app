import { describe, expect, it } from "vitest";
import { closeSeries, type Series } from "../src/calc/series";
import { closeTime } from "../src/calc/time";
import { riseAt, viewOf, type View } from "../src/calc/view";
import { between, fit, lift, scale } from "../src/ui/plot";
import { eur, market, tx, user } from "./helpers";

describe("zooming a chart", () => {
  const none: Series = { points: [], fresh: true };
  const prices = { "2027-01-04": 50, "2027-02-08": 100, "2027-02-09": 100, "2027-02-22": 130, "2027-03-08": 90, "2027-03-09": 92 };
  const u = user([tx({ price: 50 }), tx({ date: "2027-03-08", price: 95 })]);
  const s = closeSeries(u, market({ history: { [eur.id]: prices } }), "2027-03-09");
  const all = viewOf(none, s, "all")!, month = viewOf(none, s, "month")!;

  it("keeps two ranges on one line and the latest value in sight", () => {
    const W = 390, H = 320, days = ["2027-02-09", "2027-02-22", "2027-03-08", "2027-03-09"].map(closeTime);
    for (const [a, b] of [[all, month], [month, all]] as const) for (const e of [0, 0.2, 0.5, 0.8, 1]) {
      const d = between(fit(a), fit(b), e), at = scale(d, W, H);
      const y = (v: View, t: number) => at.y(riseAt(v, t, "main") + lift(d, v));
      for (const t of days) expect(y(a, t)).toBeCloseTo(y(b, t));
      expect(y(b, days.at(-1)!)).toBeGreaterThan(40);
      expect(y(b, days.at(-1)!)).toBeLessThan(H - 40);
    }
  });
  it("ends where the labels are", () => {
    const d = between(fit(all), fit(month), 1);
    expect(d).toEqual(fit(month));
    expect(lift(d, month)).toBe(0);
  });
});
