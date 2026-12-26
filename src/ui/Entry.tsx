import { useRef, useState, type ReactNode } from "react";
import { amount, check, currencyOf, idOf, needsPrice, needsQty, type Draft, type Errors } from "../calc/entry";
import { valueOn } from "../calc/time";
import { refresh } from "../data/live";
import { SourceError, usQuote } from "../data/sources";
import { patchUser, type State } from "../data/store";
import type { TxType } from "../types";
import { go } from "./App";
import { cash, rate } from "./format";

const TYPES: [TxType, string][] = [["buy", "Purchase"], ["sell", "Sale"], ["dividend", "Dividend"], ["split", "Share split"], ["fee", "Fee"]];

export function Entry({ state, instrumentId, today }: { state: State; instrumentId: string; today: string }) {
  const known = state.user.instruments[instrumentId];
  const [d, setD] = useState<Draft>({ type: "buy", ticker: known?.ticker ?? "", market: known?.market ?? "US", kind: known?.kind ?? "stock",
    name: known?.name ?? "", date: today, qty: "", price: "", fx: "", fee: "" });
  const [shown, setShown] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const usd = currencyOf(d.market) === "USD";
  const ecb = usd ? valueOn(state.market.usdPerEur, d.date) : null;
  const filled: Draft = { ...d, fx: d.fx || (ecb ? rate(ecb) : "") };
  const now = check(filled, state.user, today);
  const existing = state.user.instruments[idOf(d)];
  const total = amount(now.tx, now.errors);
  const change = (k: keyof Draft) => (e: { target: { value: string } }) => { setD({ ...d, [k]: e.target.value }); setShown({ ...shown, [k]: undefined }); };

  const fail = (errors: Errors) => {
    setShown(errors);
    form.current?.querySelector<HTMLElement>(`[name=${Object.keys(errors)[0]}]`)?.focus();
  };
  const save = async () => {
    if (Object.keys(now.errors).length > 0) return fail(now.errors);
    if (!existing && d.market === "US" && state.keys.finnhub) {
      setBusy(true);
      try { await usQuote(now.instrument.ticker, state.keys.finnhub); }
      catch (e) { if (e instanceof SourceError && e.problem === "unknown") { setBusy(false); return fail({ ticker: "This ticker is not known in the US. Check it at your broker." }); } }
      setBusy(false);
    }
    const tx = { ...now.tx, id: crypto.randomUUID(), createdAt: Date.now() };
    const id = now.instrument.id;
    // Without a price source, the price just paid is the latest one known.
    const manual = now.instrument.market !== "US" && (tx.type === "buy" || tx.type === "sell") ? { [id]: { [tx.date]: tx.price, ...state.user.manual[id] } } : {};
    patchUser((u) => ({ ...u, instruments: { ...u.instruments, [id]: now.instrument }, txs: [...u.txs, tx], manual: { ...u.manual, ...manual } }));
    void navigator.storage?.persist?.();
    void refresh();
    go("");
  };

  const field = (k: keyof Draft, label: string, hint?: string, extra: object = {}): ReactNode => (
    <label>{label}{hint && <small>{hint}</small>}
      <input name={k} autoComplete="off" value={filled[k]} onChange={change(k)} aria-invalid={!!shown[k]} aria-describedby={shown[k] ? `${k}-error` : undefined} {...extra} />
      {shown[k] && <span className="error" id={`${k}-error`}>{shown[k]}</span>}</label>
  );
  const number = { inputMode: "decimal" as const };
  const money = usd ? "in dollars" : "in euros";

  return (
    <>
      <a className="back" href={known ? `#/holding/${encodeURIComponent(known.id)}` : "#/"}>Cancel</a>
      <h1>{known ? known.name : "Add transaction"}</h1>
      <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label>What happened
          <select name="type" value={d.type} onChange={change("type")}>{TYPES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        {!known && <>
          <div className="pair">
            {field("ticker", "Ticker", undefined, { autoCapitalize: "characters", spellCheck: false, placeholder: "AAPL…" })}
            <label>Exchange
              <select name="market" value={d.market} onChange={change("market")}>
                <option value="US">United States</option><option value="AS">Amsterdam</option><option value="XETRA">Xetra, Germany</option></select></label>
          </div>
          {d.market !== "US" && <p className="small">Prices for this exchange do not load by themselves. You enter them now and then.</p>}
          {!existing && <div className="pair">
            {field("name", "Name", undefined, { placeholder: "Apple…" })}
            <label>Kind<select name="kind" value={d.kind} onChange={change("kind")}><option value="stock">Stock</option><option value="etf">ETF</option></select></label>
          </div>}
        </>}
        <div className="pair">
          {field("date", "Date", undefined, { type: "date", max: today })}
          {needsQty(d.type) && field("qty", d.type === "split" ? "New shares per old one" : "Shares", undefined, number)}
        </div>
        {needsPrice(d.type) && field("price", d.type === "dividend" ? `Amount received, ${money}` : `Price per share, ${money}`, d.type === "dividend" ? "After tax, as your broker shows it" : undefined, number)}
        {needsPrice(d.type) && usd && field("fx", "Dollars for one euro", ecb && !d.fx ? "Filled in with the ECB rate. Your broker’s rate is more exact" : "Your broker shows this rate on the receipt", number)}
        {d.type !== "split" && field("fee", "Fee, in euros", d.type === "fee" ? undefined : "Leave empty if there was none", number)}
        {d.type !== "split" && <p className="outcome" aria-live="polite"><span>{d.type === "sell" || d.type === "dividend" ? "You received" : "You paid"}</span><b>{cash(total)}</b></p>}
        <button className="primary" disabled={busy}>{busy ? "Checking ticker…" : `Save ${TYPES.find(([v]) => v === d.type)![1].toLowerCase()}`}</button>
      </form>
    </>
  );
}
