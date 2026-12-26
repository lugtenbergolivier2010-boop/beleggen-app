import { describe, expect, it } from "vitest";
import { firstOversold, position } from "../src/calc/position";
import { tx, usd } from "./helpers";

describe("position, average cost", () => {
  it("adds fees to the cost", () => {
    const p = position([tx({ qty: 10, price: 10, fee: 1 }), tx({ qty: 10, price: 20, fee: 1 })]);
    expect(p).toMatchObject({ qty: 20, cost: 302, costNet: 300 });
  });
  it("partial sale takes a share of the average cost", () => {
    const p = position([tx({ qty: 10, price: 10, fee: 2 }), tx({ type: "sell", date: "2027-02-01", qty: 4, price: 15, fee: 1 })]);
    expect(p.qty).toBeCloseTo(6);
    expect(p.cost).toBeCloseTo(61.2);
    expect(p.realized).toBeCloseTo(60 - 1 - 40.8);
  });
  it("full sale of fractional shares leaves exactly nothing", () => {
    const p = position([tx({ qty: 0.1, price: 10 }), tx({ qty: 0.2, price: 10 }), tx({ type: "sell", qty: 0.3, price: 10 })]);
    expect(p.qty).toBe(0);
    expect(p.cost).toBe(0);
  });
  it("split changes shares, not cost", () => {
    const p = position([tx({ qty: 3, price: 100 }), tx({ type: "split", date: "2027-02-01", qty: 4 })]);
    expect(p).toMatchObject({ qty: 12, cost: 300, costLocal: 300 });
  });
  it("dividend in dollars is converted and lowered by its fee", () => {
    const p = position([tx({ instrumentId: usd.id, qty: 1, price: 110, fx: 1.1 }),
      tx({ instrumentId: usd.id, type: "dividend", date: "2027-03-01", price: 12, fx: 1.2, fee: 0.5 })]);
    expect(p.dividends).toBeCloseTo(9.5);
    expect(p.cost).toBeCloseTo(100);
  });
  it("orders by date, whatever the order of entry", () => {
    expect(position([tx({ type: "sell", date: "2027-02-01", qty: 1, price: 12 }), tx({ qty: 1, price: 10 })]).realized).toBeCloseTo(2);
  });
  it("finds a sale of more than was owned", () => {
    expect(firstOversold([tx({ qty: 1, price: 10 }), tx({ type: "sell", qty: 2, price: 10 })])).toBe("EEE.AS");
    expect(firstOversold([tx({ qty: 1, price: 10 })])).toBeNull();
  });
});
