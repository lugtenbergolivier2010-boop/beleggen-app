import { useMemo, useState } from "react";
import type { Holding } from "../calc/portfolio";
import { parseNumber } from "../calc/number";
import { firstOversold, inOrder } from "../calc/position";
import { priceSeries, viewsOf } from "../calc/view";
import { usePast } from "../data/past";
import { patchUser, type State } from "../data/store";
import type { Tx } from "../types";
import { go } from "./App";
import { Chart } from "./Chart";
import { Deck } from "./Deck";
import { NoteHead } from "./NoteHead";
import { Big } from "./Big";
import { lightOf, sign } from "./notes";
import { cash, count, day, direction, moment, pct, sentence, signedCash, signedPct } from "./format";
import { whyEmpty, whyMissing } from "./useViews";

const describe = (t: Tx, c: Holding["instrument"]["currency"]): string => ({
  buy: `Bought ${count(t.qty)} at ${cash(t.price, c)}`, sell: `Sold ${count(t.qty)} at ${cash(t.price, c)}`,
  dividend: `Dividend ${cash(t.price, c)}`, fee: `Fee ${cash(t.fee)}`, split: `Split, ${count(t.qty)} for 1`,
})[t.type];

export function HoldingPage({ h, state, today }: { h: Holding; state: State; today: string }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [price, setPrice] = useState("");
  const i = h.instrument, light = lightOf(state.user, i.id);
  const txs = inOrder(state.user.txs.filter((t) => t.instrumentId === i.id)).reverse();

  const us = i.market === "US", past = usePast(i, state.keys.twelve, today);
  const { market } = state, typed = state.user.manual[i.id], closes = past && !past.problem ? past.prices : market.history[i.id];
  const views = useMemo(() => viewsOf(priceSeries(market.minutes[i.id], h.price), priceSeries(us ? { ...typed, ...closes } : typed, h.price)),
    [market.minutes, i.id, h.price, us, typed, closes]);

  const remove = (id: string) => {
    const left = state.user.txs.filter((t) => t.id !== id);
    if (firstOversold(left)) return setError("A later sale needs these shares. Delete that sale first.");
    patchUser((u) => ({ ...u, txs: left }));
    setAsking(null);
    if (txs.length === 1) go("");
  };
  const savePrice = () => {
    const value = parseNumber(price);
    if (!value) return setError("Enter a price above 0, for example 12.50.");
    patchUser((u) => ({ ...u, manual: { ...u.manual, [i.id]: { ...u.manual[i.id], [today]: value } } }));
    setPrice(""); setError("");
  };

  const flags = h.flags.filter((f) => f !== "price entered by you"); // the price itself says so
  // Only when no price comes in by itself.
  const asks = h.qty > 0 && (!us || !h.price || h.flags.includes("old price") || h.price.source === "Entered by you");
  return (
    <Deck id={`holding ${i.id}`} mark={sign[i.currency]} light={light} names={["The note", "Price", "Transactions", ...(asks ? ["Enter price"] : [])]}>
      <>
      <NoteHead light={light} glyph={sign[i.currency]} height={284} size={0.62} y={0.34}>
        <a className="back" href="#/">Portfolio</a>
        <h1 className={i.name.length > 24 ? "long" : undefined}>{i.name}</h1>
        <p><span translate="no">{i.id}</span>, {i.kind === "etf" ? "ETF" : "stock"}{h.weight !== null && `, ${pct(h.weight)} of your money`}</p>
        {h.qty > 0 && <>
          <Big value={h.value} />
          {h.unrealized !== null && <p className={`move ${direction(h.unrealized)}`}>{signedCash(h.unrealized)} ({signedPct(h.gainPct)})</p>}
        </>}
      </NoteHead>
      {flags.length > 0 && <p className="notice">{sentence(flags)}</p>}
      <dl className="lines">
        {h.qty > 0 && <>
          <div><dt>Shares</dt><dd>{count(h.qty)}</dd></div>
          <div><dt>Price{h.price && <span className="small"> {moment(h.price.asOf)}, {h.price.source}</span>}</dt><dd>{cash(h.price?.value ?? null, i.currency)}</dd></div>
          <div><dt>Average price paid</dt><dd>{cash(h.avgPrice, i.currency)}</dd></div>
          <div><dt>Cost, with fees</dt><dd>{cash(h.cost)}</dd></div>
          {i.currency === "USD" && <div><dt>Part of the gain from the dollar</dt><dd className={direction(h.fxEffect)}>{signedCash(h.fxEffect)}</dd></div>}
        </>}
        {(h.qty === 0 || txs.some((t) => t.type === "sell")) && <div><dt>Gain on what you sold</dt><dd className={direction(h.realized)}>{signedCash(h.realized)}</dd></div>}
        {txs.some((t) => t.type === "dividend") && <div><dt>Dividends</dt><dd>{cash(h.dividends)}</dd></div>}
      </dl>
      </>
      <Chart title={`Price of ${i.ticker}`} kind="price" mark={sign[i.currency]} currency={i.currency} longest={past && !past.problem ? "5 years" : "All"} views={views} txs={txs}
        empty={whyEmpty(state, us)} missing={past?.problem || (us && !past && state.keys.twelve ? "Five years of prices are loading" : whyMissing(state, views, us))} />
      <>
        <h2>Transactions</h2>
        <p className="error" role="alert">{error}</p>
        <ul className="plain">{txs.map((t) => (
          <li key={t.id}>
            <span>{describe(t, i.currency)}<br /><span className="small">{day(t.date)}{t.type !== "fee" && t.fee > 0 && `, fee ${cash(t.fee)}`}</span></span>
            {asking === t.id
              ? <span className="actions" style={{ marginTop: 0 }}><button type="button" className="danger" onClick={() => remove(t.id)}>Delete</button>
                <button type="button" onClick={() => setAsking(null)}>Keep</button></span>
              : <button type="button" className="text" onClick={() => { setAsking(t.id); setError(""); }} aria-label={`Delete: ${describe(t, i.currency)}`}>Delete…</button>}
          </li>))}</ul>
        <div className="actions"><a className="button" href={`#/add/${encodeURIComponent(i.id)}`}>Add transaction</a></div>
      </>
      {asks && <div className="soft"><div className="panel">
        <h2>Enter today’s price</h2>
        <p className="small">{us ? "Only needed while no price loads." : "There is no free price source for this exchange. Copy the price from your broker, once a month is enough."}</p>
        <form onSubmit={(e) => { e.preventDefault(); savePrice(); }}>
          <label>Price per share, {i.currency === "USD" ? "in dollars" : "in euros"}
            <input name="manual-price" inputMode="decimal" autoComplete="off" placeholder={h.price ? `${h.price.value.toFixed(2)}…` : "0.00…"} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
          <button className="primary">Save price</button>
        </form>
      </div></div>}
    </Deck>
  );
}
