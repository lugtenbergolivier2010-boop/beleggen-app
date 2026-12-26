import { useState, type CSSProperties } from "react";
import type { Holding } from "../calc/portfolio";
import { parseNumber } from "../calc/number";
import { firstOversold, inOrder } from "../calc/position";
import { patchUser, type State } from "../data/store";
import type { Tx } from "../types";
import { go } from "./App";
import { Deck } from "./Deck";
import { NoteHead } from "./NoteHead";
import { Big } from "./Big";
import { noteColor, sign } from "./notes";
import { cash, count, day, direction, moment, pct, sentence, signedCash, signedPct } from "./format";

const describe = (t: Tx, c: Holding["instrument"]["currency"]): string => ({
  buy: `Bought ${count(t.qty)} at ${cash(t.price, c)}`, sell: `Sold ${count(t.qty)} at ${cash(t.price, c)}`,
  dividend: `Dividend ${cash(t.price, c)}`, fee: `Fee ${cash(t.fee)}`, split: `Split, ${count(t.qty)} for 1`,
})[t.type];

export function HoldingPage({ h, state, today }: { h: Holding; state: State; today: string }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [price, setPrice] = useState("");
  const i = h.instrument;
  const txs = inOrder(state.user.txs.filter((t) => t.instrumentId === i.id)).reverse();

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

  return (
    <Deck id={`holding ${i.id}`} mark={sign[i.currency]} names={h.qty > 0 ? ["The note", "Transactions", "Price"] : ["The note", "Transactions"]}>
      <>
      <NoteHead color={noteColor(state.user, i.id)} glyph={sign[i.currency]} height={400}>
        <a className="back" href="#/">Portfolio</a>
        <h1>{i.name}</h1>
        <p><span translate="no">{i.id}</span>, {i.kind === "etf" ? "ETF" : "stock"}</p>
        {h.qty > 0 && <>
          <Big value={h.value} />
          <p className="move">{signedCash(h.unrealized)} ({signedPct(h.gainPct)})</p>
        </>}
      </NoteHead>
      {h.flags.length > 0 && <p className="notice">{sentence(h.flags)}</p>}
      <dl className="lines">
        {h.qty > 0 && <>
          <div><dt>Shares</dt><dd>{count(h.qty)}</dd></div>
          <div><dt>Price{h.price && <span className="small"> {moment(h.price.asOf)}, {h.price.source}</span>}</dt><dd>{cash(h.price?.value ?? null, i.currency)}</dd></div>
          <div><dt>Average price paid</dt><dd>{cash(h.avgPrice, i.currency)}</dd></div>
          <div><dt>Cost, with fees</dt><dd>{cash(h.cost)}</dd></div>
          {i.currency === "USD" && <div><dt>Part of the gain from the dollar</dt><dd className={direction(h.fxEffect)}>{signedCash(h.fxEffect)}</dd></div>}
          <div><dt>Share of your portfolio</dt><dd>{pct(h.weight)}</dd></div>
        </>}
        <div><dt>Gain on what you sold</dt><dd className={direction(h.realized)}>{signedCash(h.realized)}</dd></div>
        <div><dt>Dividends</dt><dd>{cash(h.dividends)}</dd></div>
      </dl>
      <div className="actions"><a className="button" href={`#/add/${encodeURIComponent(i.id)}`}>Add transaction</a></div>
      </>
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
      </>
      {h.qty > 0 && <div className="soft" style={{ "--note": noteColor(state.user, i.id) } as CSSProperties}><div className="panel">
        <h2>Enter today’s price</h2>
        <p className="small">{i.market === "US" ? "Only needed when no price loads." : "There is no free price source for this exchange. Copy the price from your broker, once a month is enough."}</p>
        <form onSubmit={(e) => { e.preventDefault(); savePrice(); }}>
          <label>Price per share in {i.currency}
            <input name="manual-price" inputMode="decimal" autoComplete="off" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
          <button className="primary">Save price</button>
        </form>
      </div></div>}
    </Deck>
  );
}
