import type { Portfolio } from "../calc/portfolio";
import { valueSeries } from "../calc/series";
import { latest, usMarketOpen } from "../calc/time";
import { refresh } from "../data/live";
import type { State } from "../data/store";
import { Chart } from "./Chart";
import { Engraving, type Ink } from "./Engraving";
import { Big } from "./Big";
import { Coins } from "./Coins";
import { Deck } from "./Deck";
import { Note } from "./Note";
import { NOTES, noteColor } from "./notes";
import { cash, day, direction, rate, signedCash, signedPct } from "./format";

export const Disclaimer = () => <p className="legal">For personal use. Not investment advice. Investing carries risk and you may lose your capital.</p>;

function Notices({ p, state }: { p: Portfolio; state: State }) {
  const us = p.open.some((h) => h.instrument.market === "US");
  return (
    <div aria-live="polite">
      {p.missing.length > 0 && p.value !== null &&
        <p className="notice">Not in the total: {p.missing.map((h) => h.instrument.ticker).join(", ")}. The price or exchange rate is missing.</p>}
      {(us && !(state.keys.finnhub && state.keys.twelve)) &&
        <p className="notice">Add your two free price keys to load US prices. <a href="#/settings">Open settings</a></p>}
      {state.problems.map((t) => <p className="notice" key={t}>{t}</p>)}
    </div>
  );
}

export function Home({ p, state, today }: { p: Portfolio; state: State; today: string }) {
  if (state.user.txs.length === 0) return (
    <section className="start">
      <Engraving alive glyph="€" inks={NOTES.map((color) => ({ color, share: 1 }))} fade="bottom" />
      <h1>Add your first purchase</h1>
      <p>Enter what you bought, how many shares and the price you paid.</p>
      <a className="button" href="#/add">Add purchase</a>
      <p className="small">It stays on this phone. Have a backup? <a href="#/settings">Restore it</a></p>
      <Disclaimer />
    </section>
  );
  const points = valueSeries(state.user, state.market, today);
  const usd = latest(state.market.usdPerEur);
  const live = p.open.some((h) => h.price?.source === "Finnhub");
  const colors = Object.fromEntries(Object.keys(state.user.instruments).map((id) => [id, noteColor(state.user, id)]));
  const inks: Ink[] = p.open.filter((h) => h.value).map((h) => ({ color: colors[h.instrument.id]!, share: h.value! }));
  return (
    <Deck id="home" names={["Today", "Growth", "Notes", "Coins", "Result"]}>
      <div className="total">
        <Engraving alive glyph="€" inks={inks.length > 0 ? inks : [{ color: "#C9D1D9", share: 1 }]} y={0.47} fade="bottom" />
        <h1>Your money today</h1>
        <Big value={p.value} />
        {p.value !== null && <p className={`gain ${direction(p.unrealized)}`}>{signedCash(p.unrealized)} <span>({signedPct(p.gainPct)})</span> <small>on what you own</small></p>}
        <Notices p={p} state={state} />
      </div>
      {points.length > 1
        ? <Chart title="Worth against paid" main="Worth" other="Paid" stepped colors={colors} points={points.map((q) => ({ date: q.date, main: q.value, parts: q.parts, other: q.cost }))} />
        : <><h2>Worth against paid</h2><p className="empty">The chart appears once there are prices for two days.</p></>}
      <>
        <h2>What you own</h2>
        {p.open.length === 0 ? <p className="empty">You own nothing right now.</p>
          : <ul className="notes">{p.open.map((h, n) => <Note key={h.instrument.id} index={n} h={h} color={colors[h.instrument.id]!} />)}</ul>}
        {p.closed.length > 0 && <><h2 className="next">Sold</h2>
          <ul className="plain">{p.closed.map((h) => <li key={h.instrument.id}><a href={`#/holding/${encodeURIComponent(h.instrument.id)}`}>{h.instrument.name}</a>
            <span className={direction(h.gain)}>{signedCash(h.gain)}</span></li>)}</ul></>}
      </>
      <Coins open={p.open} colors={colors} />
      <>
        <div className="note result" style={{ background: p.gain < 0 ? "var(--bad)" : "var(--good)" }}>
          <Engraving alive glyph={p.gain < 0 ? "−" : "+"} inks={[{ color: "#000", share: 1 }]} height={190} size={1.3} x={0.8} fade="left" />
          <h2 className="who">Total result</h2><span className="worth"><b>{signedCash(p.gain)}</b></span>
        </div>
        <dl className="lines">
          <div><dt>Cost of what you own, with fees</dt><dd>{cash(p.cost)}</dd></div>
          <div><dt>Gain on what you own</dt><dd className={direction(p.unrealized)}>{signedCash(p.unrealized)}</dd></div>
          <div className="sub"><dt>of which the dollar</dt><dd className={direction(p.fxEffect)}>{signedCash(p.fxEffect)}</dd></div>
          <div><dt>Gain on what you sold</dt><dd className={direction(p.realized)}>{signedCash(p.realized)}</dd></div>
          <div><dt>Dividends</dt><dd>{cash(p.dividends)}</dd></div>
          {p.fees > 0 && <div><dt>Other fees</dt><dd>{signedCash(-p.fees)}</dd></div>}
        </dl>
        <div className="small source">
          <p>{live && (usMarketOpen(new Date()) ? "New York is open. US prices refresh every minute. " : "New York is closed. US prices are the last ones traded. ")}
            {usd && `€1 = $${rate(usd.value)}, ECB rate of ${day(usd.day)}.`}</p>
          <button type="button" onClick={() => void refresh()} disabled={state.busy}>{state.busy ? "Refreshing…" : "Refresh prices"}</button>
          <Disclaimer />
        </div>
      </>
    </Deck>
  );
}
