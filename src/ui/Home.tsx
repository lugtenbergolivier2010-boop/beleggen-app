import type { Holding, Portfolio } from "../calc/portfolio";
import { valueSeries } from "../calc/series";
import { latest, usMarketOpen } from "../calc/time";
import { refresh } from "../data/live";
import type { State } from "../data/store";
import { Chart } from "./Chart";
import { cash, count, day, direction, moment, pct, rate, signedCash, signedPct } from "./format";

export function Row({ h }: { h: Holding }) {
  const i = h.instrument;
  return (
    <li>
      <a className="holding" href={`#/holding/${encodeURIComponent(i.id)}`}>
        <span className="name"><b translate="no">{i.ticker}</b><span>{i.name}</span></span>
        <span className="figures"><b>{cash(h.value)}</b>
          <span className={direction(h.unrealized)}>{h.unrealized === null ? "" : `${signedCash(h.unrealized)} (${signedPct(h.gainPct)})`}</span></span>
        <span className="meta">
          <span>{count(h.qty)} × {cash(h.price?.value ?? null, i.currency)}{h.price && `, ${moment(h.price.asOf)}`}</span>
          <span>{h.weight === null ? "" : `${pct(h.weight)} of total`}</span>
        </span>
        {h.flags.length > 0 && <span className="flags">{h.flags.map((f) => f[0]!.toUpperCase() + f.slice(1)).join(", ")}</span>}
        {h.weight !== null && <span className="share"><span style={{ width: `${h.weight * 100}%` }} /></span>}
      </a>
    </li>
  );
}

function Notices({ p, state }: { p: Portfolio; state: State }) {
  const us = p.open.some((h) => h.instrument.market === "US");
  const eu = p.open.some((h) => h.instrument.market !== "US");
  return (
    <div aria-live="polite">
      {p.missing.length > 0 && p.value !== null &&
        <p className="notice">Not in the total: {p.missing.map((h) => h.instrument.ticker).join(", ")}. The price or exchange rate is missing.</p>}
      {((us && !state.keys.finnhub) || (eu && !state.keys.eodhd)) &&
        <p className="notice">Add your free price keys to load prices. <a href="#/settings">Open settings</a></p>}
      {state.problems.map((t) => <p className="notice" key={t}>{t}</p>)}
    </div>
  );
}

export function Home({ p, state, today }: { p: Portfolio; state: State; today: string }) {
  if (state.user.txs.length === 0) return (
    <section className="start">
      <h1>Add your first purchase</h1>
      <p>Enter what you bought, how many shares and the price you paid. Your portfolio value starts from there.</p>
      <a className="button" href="#/add">Add purchase</a>
      <p className="small">Everything you enter stays on this phone. Have a backup? <a href="#/settings">Restore it</a></p>
    </section>
  );
  const points = valueSeries(state.user, state.market, today);
  const usd = latest(state.market.usdPerEur);
  const live = p.open.some((h) => h.price?.source === "Finnhub");
  return (
    <>
      <header className="total">
        <div className="bar"><h1>Portfolio value</h1><a className="button" href="#/add">Add</a></div>
        <p className="value">{cash(p.value)}</p>
        {p.value !== null && <p className={`gain ${direction(p.unrealized)}`}>{signedCash(p.unrealized)} <span>({signedPct(p.gainPct)})</span> <small>on what you own</small></p>}
      </header>
      <Notices p={p} state={state} />
      {points.length > 1
        ? <Chart title="Value and cost" main="Value" other="Cost" stepped points={points.map((q) => ({ date: q.date, main: q.value, other: q.cost }))} />
        : <p className="empty">The chart appears once there are prices for two days.</p>}
      <section>
        <h2>Holdings</h2>
        {p.open.length === 0 ? <p className="empty">You own nothing right now.</p>
          : <ul className="holdings">{p.open.map((h) => <Row key={h.instrument.id} h={h} />)}</ul>}
      </section>
      <section>
        <h2>Result so far</h2>
        <dl className="lines">
          <div><dt>Cost of what you own, with fees</dt><dd>{cash(p.cost)}</dd></div>
          <div><dt>Gain on what you own</dt><dd className={direction(p.unrealized)}>{signedCash(p.unrealized)}</dd></div>
          <div className="sub"><dt>of which the dollar</dt><dd className={direction(p.fxEffect)}>{signedCash(p.fxEffect)}</dd></div>
          <div><dt>Gain on what you sold</dt><dd className={direction(p.realized)}>{signedCash(p.realized)}</dd></div>
          <div><dt>Dividends</dt><dd>{cash(p.dividends)}</dd></div>
          {p.fees > 0 && <div><dt>Other fees</dt><dd>{signedCash(-p.fees)}</dd></div>}
          <div className="sum"><dt>Total result</dt><dd className={direction(p.gain)}>{signedCash(p.gain)}</dd></div>
        </dl>
      </section>
      {p.closed.length > 0 && <section><h2>Sold</h2>
        <ul className="plain">{p.closed.map((h) => <li key={h.instrument.id}><a href={`#/holding/${encodeURIComponent(h.instrument.id)}`}>{h.instrument.name}</a>
          <span className={direction(h.gain)}>{signedCash(h.gain)}</span></li>)}</ul></section>}
      <section className="small source">
        <p>{live && (usMarketOpen(new Date()) ? "New York is open. US prices refresh every minute. " : "New York is closed. US prices are the last ones traded. ")}
          {usd && `€1 = $${rate(usd.value)}, ECB rate of ${day(usd.day)}.`}</p>
        <button type="button" onClick={() => void refresh()} disabled={state.busy}>{state.busy ? "Refreshing…" : "Refresh prices"}</button>
      </section>
    </>
  );
}
