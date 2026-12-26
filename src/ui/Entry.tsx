import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { amount, check, currencyOf, idOf, needsPrice, needsQty, type Draft, type Errors } from "../calc/entry";
import { valueOn } from "../calc/time";
import { refresh } from "../data/live";
import { SourceError, usQuote } from "../data/sources";
import { patchUser, type State } from "../data/store";
import type { TxType } from "../types";
import { go } from "./App";
import { Deck } from "./Deck";
import { Big } from "./Big";
import { Bill, KindArt } from "./Bill";
import { Engraving } from "./Engraving";
import { Icon, type IconName } from "./Icon";
import { say } from "./toast";
import { still } from "./motion";
import { cash, count, day, rate } from "./format";
import { lightOf } from "./notes";

const TYPES: [TxType, string][] = [["buy", "Buy"], ["sell", "Sell"], ["dividend", "Dividend"], ["split", "Split"], ["fee", "Fee"]];
const NOUN: Record<TxType, string> = { buy: "purchase", sell: "sale", dividend: "dividend", split: "split", fee: "fee" };

const MARKETS = [["US", "$ US"], ["AS", "€ Amsterdam"], ["XETRA", "€ Xetra"]] as const;
const KINDS = [["stock", "Stock"], ["etf", "ETF"]] as const;

let visits = 0;

/** Read out but not shown: the sign in the field already tells. */
const Said = ({ children }: { children: string }) => <span className="hidden">, {children}</span>;

function Pick({ name, label, options, value, onChange, art }:
  { name: string; /** A drawing above or beside each choice. */ art?: (v: string) => ReactNode; label: string; options: readonly (readonly [string, string])[]; value: string; onChange: (e: { target: { value: string } }) => void }) {
  return (
    <fieldset><legend>{label}</legend>
      <div className={`pick by-${name}`}>{options.map(([v, text]) => (
        <label key={v}><input type="radio" name={name} value={v} checked={v === value} onChange={onChange} /><span>{art?.(v)}{text}</span></label>))}</div>
    </fieldset>
  );
}

export function Entry({ state, instrumentId, today }: { state: State; instrumentId: string; today: string }) {
  const known = state.user.instruments[instrumentId];
  const [d, setD] = useState<Draft>({ type: "buy", ticker: known?.ticker ?? "", market: known?.market ?? "US", kind: known?.kind ?? "stock",
    name: known?.name ?? "", date: today, qty: "", price: "", fx: "", fee: "" });
  const [shown, setShown] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  /** Set once saved, with the amount that flies off. */
  const [sent, setSent] = useState<{ total: number | null } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const [goTo, setGoTo] = useState<{ page: number }>();
  const [visit] = useState(() => ++visits); // each visit starts at the first page

  const usd = currencyOf(d.market) === "USD";
  const ecb = usd ? valueOn(state.market.usdPerEur, d.date) : null;
  const filled: Draft = { ...d, fx: d.fx || (ecb ? rate(ecb) : "") };
  const now = check(filled, state.user, today);
  const existing = state.user.instruments[idOf(d)];
  const total = sent ? sent.total : amount(now.tx, now.errors);
  // How much of what is needed is filled in, from 0 to 1.
  const asked: (keyof Draft)[] = ["ticker", ...(needsQty(d.type) ? ["qty" as const] : []), ...(needsPrice(d.type) ? ["price" as const] : [])];
  const full = asked.filter((k) => d[k] && !now.errors[k]).length / asked.length;
  const change = (k: keyof Draft) => (e: { target: { value: string } }) => { setD({ ...d, [k]: e.target.value }); setShown({ ...shown, [k]: undefined }); };

  const fail = (errors: Errors) => {
    setShown(errors);
    const name = Object.keys(errors)[0]!;
    setGoTo({ page: name === "ticker" ? 0 : 1 });
    form.current?.querySelector<HTMLElement>(`[name=${name}]`)?.focus({ preventScroll: true });
  };
  const save = async () => {
    if (sent) return;
    if (Object.keys(now.errors).length > 0) return fail(now.errors);
    if (!existing && d.market === "US" && state.keys.finnhub) {
      setBusy(true);
      try { await usQuote(now.instrument.ticker, state.keys.finnhub); }
      catch (e) { if (e instanceof SourceError && e.problem === "unknown") { setBusy(false); return fail({ ticker: "Not a US ticker. Check it at your broker." }); } }
      setBusy(false);
    }
    setSent({ total });
    const tx = { ...now.tx, id: crypto.randomUUID(), createdAt: Date.now() };
    const id = now.instrument.id;
    // Without a price source, the price just paid is the latest one known.
    const manual = now.instrument.market !== "US" && (tx.type === "buy" || tx.type === "sell") ? { [id]: { [tx.date]: tx.price, ...state.user.manual[id] } } : {};
    patchUser((u) => ({ ...u, instruments: { ...u.instruments, [id]: now.instrument }, txs: [...u.txs, tx], manual: { ...u.manual, ...manual } }));
    void navigator.storage?.persist?.();
    void refresh();
    say(`${NOUN[tx.type][0]!.toUpperCase()}${NOUN[tx.type].slice(1)} saved: ${now.instrument.ticker}`);
    const here = location.hash;
    setTimeout(() => { if (location.hash === here) go(""); }, still() ? 0 : 460);
  };

  const light = lightOf(state.user, now.instrument.id);
  const field = (k: keyof Draft, label: ReactNode, hint?: string, extra: object = {}, mark?: string): ReactNode => (
    <label className={mark && "marked"}>{label}{hint && <small>{hint}</small>}
      {mark && <i aria-hidden="true">{mark}</i>}
      <input name={k} autoComplete="off" value={filled[k]} onChange={change(k)} aria-invalid={!!shown[k]} aria-describedby={shown[k] ? `${k}-error` : undefined} {...extra} />
      {shown[k] && <span className="error" id={`${k}-error`}><Icon name="alert" size={16} />{shown[k]}</span>}</label>
  );
  const number = { inputMode: "decimal" as const };
  const money = usd ? "in dollars" : "in euros";

  const mark = usd ? "$" : "€", back = known ? `#/holding/${encodeURIComponent(known.id)}` : "#/";
  const priced = now.tx.qty > 0 && now.tx.price > 0;

  return (
      <form ref={form} className="entry" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Deck id={`entry ${visit}`} mark={mark} names={["What", "How much"]} go={goTo} head={
      <header className={`preview ${sent ? "sent" : ""}`} style={{ "--full": full } as CSSProperties}>
        <Bill mark="€" className="left" /><Bill mark={mark} aqua className="right" />
        <div className="card receipt">
          <Engraving alive beat={`${now.instrument.ticker} ${total} ${d.type}`} glyph={mark} light={light} size={0.96} x={0.809} fade="left" />
          <h1>{now.instrument.ticker || `New ${NOUN[d.type]}`}</h1>
          <p className="what">{now.instrument.ticker && `${NOUN[d.type][0]!.toUpperCase()}${NOUN[d.type].slice(1)}, `}{d.date && day(d.date)}</p>
          <div className="sum">{d.type === "split" ? <span>Changes your shares, not your money</span> : <>
            <span>{needsQty(d.type) && priced ? `${count(now.tx.qty)} × ${cash(now.tx.price, now.instrument.currency)}` : d.type === "sell" || d.type === "dividend" ? "Received" : "Paid"}</span>
            <span className={total === null ? "blank" : ""}><Big value={total ?? 0} /></span></>}</div>
        </div>
      </header>}>
        <>
        <div className="panel">
          <Pick name="type" label="What happened" options={TYPES} value={d.type} onChange={change("type")} art={(v) => <Icon name={v as IconName} />} />
          {!known && <Pick name="market" label="Where it trades" options={MARKETS} value={d.market} onChange={change("market")} />}
          {!known && d.market !== "US" && <p className="small">Prices for this exchange do not load by themselves. You enter them now and then.</p>}
        </div>
        {!known && <div className="panel">
          <div className="pair">
            {field("ticker", "Ticker", undefined, { autoCapitalize: "characters", spellCheck: false, placeholder: "AAPL…" })}
            {!existing && field("name", "Name", undefined, { placeholder: "Apple…" })}
          </div>
          {!existing && <Pick name="kind" label="Kind" options={KINDS} value={d.kind} onChange={change("kind")} art={(v) => <KindArt kind={v as "stock" | "etf"} />} />}
        </div>}
        <div className="golden"><a className="button quiet" href={back}>Cancel</a><button type="button" className="primary" onClick={() => setGoTo({ page: 1 })}>Next</button></div>
        </>
        <>
        <div className="panel">
          {(needsQty(d.type) || needsPrice(d.type)) && <div className="pair">
            {needsQty(d.type) && field("qty", d.type === "split" ? "New shares for each old one" : "Shares", undefined, { ...number, placeholder: "0.5…" }, "×")}
            {needsPrice(d.type) && field("price", d.type === "dividend" ? <>Amount received<Said>{money}</Said></> : <>Price per share<Said>{money}</Said></>,
              d.type === "dividend" ? "After tax, as your broker shows it" : undefined, { ...number, placeholder: "0.00…" }, usd ? "$" : "€")}
          </div>}
          {needsPrice(d.type) && usd && field("fx", "Dollars for one euro", ecb && !d.fx ? "Filled in with the ECB rate. Your broker’s rate is more exact." : state.busy && !d.fx ? "Looking up the ECB rate…" : "Your broker shows this rate on the receipt.", number, "$")}
          <div className="pair">
            {d.type !== "split" && field("fee", <>{d.type === "fee" ? "Fee" : "Fee, if any"}<Said>in euros</Said></>, undefined, { ...number, placeholder: "0.00…" }, "€")}
            {field("date", "Date", undefined, { type: "date", max: today })}
          </div>
        </div>
        <div className="golden"><button type="button" className="quiet" onClick={() => setGoTo({ page: 0 })}>Back</button><button className="primary" disabled={busy}>{busy ? "Checking ticker…" : `Save ${NOUN[d.type]}`}</button></div>
        </>
      </Deck>
      </form>
  );
}
