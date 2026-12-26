import { compare, timeWeightedReturn, valueSeries } from "../calc/series";
import type { State } from "../data/store";
import { Chart } from "./Chart";
import { cash, direction, signedCash, signedPct } from "./format";

export function Compare({ state, today }: { state: State; today: string }) {
  const points = valueSeries(state.user, state.market, today);
  const c = compare(points, state.market);
  const end = c?.at(-1);
  const twr = timeWeightedReturn(points);
  return (
    <>
      <h1>You and the world market</h1>
      <p className="lead">What if you had put the same money, on the same days, in a fund that follows the whole world?</p>
      {!c || c.length < 2 || !end
        ? <p className="empty">{points.length < 2 ? "This needs prices for at least two days."
          : "There is no world fund price yet for a day on which you bought or sold. The free price source goes back one year and needs your EODHD key."}</p>
        : <>
          <Chart title="Same money, two routes" main="Yours" other="World fund" points={c.map((q) => ({ date: q.date, main: q.value, other: q.benchmark }))} />
          <dl className="lines">
            <div><dt>Your portfolio</dt><dd>{cash(end.value)}</dd></div>
            <div><dt>World fund</dt><dd>{cash(end.benchmark)}</dd></div>
            <div className="sum"><dt>Difference</dt><dd className={direction(end.value - end.benchmark)}>{signedCash(end.value - end.benchmark)}</dd></div>
          </dl>
        </>}
      {twr !== null && points.length > 1 && <dl className="lines">
        <div><dt>Your return since the start, deposits left out</dt><dd className={direction(twr, 0.0005)}>{signedPct(twr)}</dd></div>
      </dl>}
      <p className="small">World fund: Vanguard Total World Stock (VT), converted to euros, without its dividends. A few months say little, look at years.</p>
    </>
  );
}
