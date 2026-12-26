import { describe, expect, it } from "vitest";
import { coinCounts, coinWorth, MOST_COINS, stepCoins, tip, type Coin } from "../src/calc/coins";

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
  const at = (x: number, y: number): Coin => ({ x, y, vx: 0, vy: 0, r: 30, angle: 0, color: "", mark: "" });
  it("tips a coin that balances on one other", () => {
    const tower = [at(360, 370), at(360, 310)];
    expect(tip(tower, 390, 400, 0, 1)).toBe(true);
    expect(tower.map((c) => c.vx)).toEqual([0, -110]);
  });
  it("leaves coins alone that lie on the floor, between two others or against a wall", () => {
    expect(tip([at(100, 370), at(160, 370), at(130, 318.04)], 390, 400, 0, 1)).toBe(false);
    expect(tip([at(320, 370), at(360, 325.3)], 390, 400, 0, 1)).toBe(false);
  });
});
