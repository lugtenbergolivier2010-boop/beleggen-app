import { describe, expect, it } from "vitest";
import { amount, check, type Draft } from "../src/calc/entry";
import { eur, tx, user } from "./helpers";

const draft: Draft = { type: "buy", ticker: "zzz", market: "US", kind: "stock", name: "", date: "2027-01-05", qty: "0,5", price: "110", fx: "1,1", fee: "1" };
const run = (d: Partial<Draft>) => check({ ...draft, ...d }, user([tx({ qty: 1, price: 10 })]), "2027-01-08");

describe("entry", () => {
  it("converts dollars and adds the fee", () => {
    const r = run({});
    expect(r.errors).toEqual({});
    expect(r.instrument).toMatchObject({ id: "ZZZ.US", name: "ZZZ", currency: "USD" });
    expect(amount(r.tx, r.errors)).toBeCloseTo(51);
  });
  it("ignores the rate for euro listings", () => expect(run({ market: "AS", fx: "" }).tx.fx).toBe(1));
  it.each([[{ qty: "0" }, "qty"], [{ price: "" }, "price"], [{ fx: "" }, "fx"], [{ fee: "x" }, "fee"], [{ date: "2027-01-09" }, "date"],
    [{ ticker: "a b" }, "ticker"], [{ type: "sell", ticker: eur.ticker, market: "AS", qty: "2" }, "qty"]] as [Partial<Draft>, string][])("%o", (d, field) =>
    expect(Object.keys(run(d).errors)).toEqual([field]));
});
