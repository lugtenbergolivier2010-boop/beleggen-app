import { describe, expect, it } from "vitest";
import { coinCounts, coinWorth, MOST_COINS, stepCoins, type Coin } from "../src/calc/coins";

describe("coins", () => {
  it("picks a round amount that keeps the pile small", () => {
    expect([20, 200, 257, 5000].map(coinWorth)).toEqual([1, 5, 10, 200]);
    expect(90000 / coinWorth(90000)).toBeLessThanOrEqual(MOST_COINS);
  });
  it("gives counts that add up to the rounded total", () => expect(coinCounts([159, 78, 20.25], 10)).toEqual([16, 8, 2]));
  it("comes to rest inside the box without overlap", () => {
    const coins: Coin[] = Array.from({ length: 26 }, (_, i) => ({ x: 40 + ((i * 97) % 300), y: -i * 30, vx: 0, vy: 0, r: 30, angle: 0, color: "", mark: "" }));
    let fast = 0;
    for (let i = 0; i < 2400; i++) fast = stepCoins(coins, 390, 400, 0, 1900, 0.004, null);
    expect(fast).toBeLessThan(14);
    for (const a of coins) {
      expect(a.x).toBeGreaterThan(29); expect(a.x).toBeLessThan(361); expect(a.y).toBeLessThan(371);
      for (const b of coins) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(54);
    }
  });
});
