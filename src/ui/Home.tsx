import type { Portfolio } from "../calc/portfolio";
import { latest, usMarketOpen } from "../calc/time";
import { refresh } from "../data/live";
import type { State } from "../data/store";
import { useState, type CSSProperties } from "react";
import { Icon } from "./Icon";
import { Chart, Spark } from "./Chart";
import { Engraving } from "./Engraving";
import { Big } from "./Big";
import { Coins } from "./Coins";
import { Deck } from "./Deck";
import { Note } from "./Note";
import { lightOf } from "./notes";
import { BAD, GOOD } from "./plot";
import { cash, day, direction, rate, signedCash, signedPct, when } from "./format";
import { useViews, whyEmpty, whyMissing } from "./useViews";

export const Disclaimer = () => <p className="legal">For personal use. Not investment advice. Investing carries risk and you may lose your capital.</p>;

function Notices({ p, state }: { p: Portfolio; state: State }) {
  const us = p.open.some((h) => h.instrument.market === "US");
  return (
    <div aria-live="polite">
      {p.missing.length > 0 && p.value !== null &&
        <p className="notice">Not in the total: {p.missing.map((h) => h.instrument.ticker).join(", ")}. The price or exchange rate is missing.</p>}
      {us && !state.keys.twelve &&
        <p className="notice">{state.keys.finnhub ? "Charts need" : "US prices need"} a free Twelve Data key. <a href="#/settings">Open settings</a></p>}
      {state.problems.map((t) => <p className="notice" key={t}>{t}</p>)}
    </div>
  );
}

const Stat = ({ name, gain, part }: { name: string; gain: number | null; part: number | null }) => (
  <p className="stat"><span>{name}</span><b className={direction(gain)}>{signedCash(gain)}</b><span className={direction(gain)}>{signedPct(part)}</span></p>
);

/** The largest holdings, each as wide as its share. */
function Owned({ p }: { p: Portfolio }) {
  return <ul className="owned">{p.open.slice(0, 3).map((h) => (
    <li key={h.instrument.id} style={{ "--w": Math.max(0.16, h.weight ?? 0) } as CSSProperties}><a href={`#/holding/${encodeURIComponent(h.instrument.id)}`}>
      <b translate="no">{h.instrument.ticker}</b><span className="of">{h.weight !== null && `${Math.round(h.weight * 100)}%`}</span>
      <span className="is">{cash(h.value)}</span><span className={`mv ${direction(h.unrealized)}`}>{signedPct(h.gainPct)}</span></a></li>))}</ul>;
}

export function Home({ p, state, today }: { p: Portfolio; state: State; today: string }) {
  const { views } = useViews(state, today);
  const [goTo, setGoTo] = useState<{ page: number }>();
  if (state.user.txs.length === 0) return (
    <section className="start">
      <div className="card art"><Engraving alive glyph="€" above size={0.84} fade="bottom" />
        <h1>Add your first purchase</h1>
        <p>Enter what you bought, how many shares and the price you paid.</p></div>
      <div className="doors"><a className="door main" href="#/add"><Icon name="add" size={34} /><b>Add purchase</b></a>
        <a className="door" href="#/settings"><b>Restore</b><span>from a backup</span></a><a className="door" href="#/settings"><b>Prices</b><span>add your free key</span></a></div>
      <p className="small">It stays on this phone.</p>
      <Disclaimer />
    </section>
  );
  const usd = latest(state.market.usdPerEur);
  const us = p.open.some((h) => h.instrument.market === "US");
  const live = p.open.some((h) => h.instrument.market === "US" && h.price && h.price.source !== "Entered by you");
  const lights = Object.fromEntries(Object.keys(state.user.instruments).map((id) => [id, lightOf(state.user, id)]));
  const last = views.day?.moments.at(-1), moved = last ? last.main - last.other : 0;
  const recent = views.month;
  return (
    <Deck id="home" names={["Today", "Growth", "Notes", "Coins", "Result"]} go={goTo}>
      <div className="today">
        <section className="card hero">
          <Engraving alive glyph="€" above size={0.84} fade="bottom" />
          <h1>Your money today</h1>
          <Big value={p.value} />
        </section>
        <div className="below">
          <div className="stats">
            {p.value !== null && <Stat name="On what you own" gain={p.unrealized} part={p.gainPct} />}
            {last && <Stat name={last.at.slice(0, 10) === today ? "Today" : `On ${when(last.at.slice(0, 10))}`} gain={moved} part={moved / last.money} />}
          </div>
          <Notices p={p} state={state} />
          {recent && <button type="button" className="glance" onClick={() => setGoTo({ page: 1 })}>
            <span>{recent.fresh ? "Since your first purchase" : "The past month"}</span><Spark view={recent} w={390} h={55} area /></button>}
          <Owned p={p} />
        </div>
      </div>
      <Chart title="Your money over time" kind="money" views={views} txs={state.user.txs} empty={whyEmpty(state, us)} missing={whyMissing(state, views, us)} />
      <>
        <h2>What you own</h2>
        {p.open.length === 0 ? <p className="empty">You own nothing right now.</p>
          : <ul className="notes">{p.open.map((h, n) => <Note key={h.instrument.id} index={n} h={h} light={lights[h.instrument.id]!} />)}</ul>}
        {p.closed.length > 0 && <><h2 className="next">Sold</h2>
          <ul className="plain">{p.closed.map((h) => <li key={h.instrument.id}><a href={`#/holding/${encodeURIComponent(h.instrument.id)}`}>{h.instrument.name}</a>
            <span className={direction(h.gain)}>{signedCash(h.gain)}</span></li>)}</ul></>}
      </>
      <Coins open={p.open} lights={lights} />
      <>
        <div className="card result">
          <Engraving alive glyph={p.gain < 0 ? "−" : "+"} light={p.gain < 0 ? BAD : GOOD} size={1.2} x={0.809} fade="left" />
          <h2 className="who">Total result</h2><span className={`worth ${direction(p.gain)}`}><b>{signedCash(p.gain)}</b></span>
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
          <p>{live && (usMarketOpen(new Date()) ? `New York is open. US prices refresh every ${state.keys.finnhub ? "minute" : "ten minutes"}. ` : "New York is closed. US prices are the last ones traded. ")}
            {usd && `€1 = $${rate(usd.value)}, ECB rate of ${day(usd.day)}.`}</p>
          <button type="button" onClick={() => void refresh(true)} disabled={state.busy}>{state.busy ? "Refreshing…" : "Refresh prices"}</button>
          <Disclaimer />
        </div>
      </>
    </Deck>
  );
}
