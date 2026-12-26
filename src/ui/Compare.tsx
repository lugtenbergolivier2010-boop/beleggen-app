import { compare, timeWeightedReturn, valueSeries } from "../calc/series";
import type { State } from "../data/store";
import { Chart } from "./Chart";
import { NoteHead } from "./NoteHead";
import { noteColor } from "./notes";
import { cash, direction, signedCash, signedPct } from "./format";

export function Compare({ state, today }: { state: State; today: string }) {
  const points = valueSeries(state.user, state.market, today);
  const c = compare(points, state.market);
  const end = c?.at(-1);
  const twr = timeWeightedReturn(points);
  const colors = Object.fromEntries(Object.keys(state.user.instruments).map((id) => [id, noteColor(state.user, id)]));
  return (
    <>
      <NoteHead color="#FF8CC6" glyph="%" height={400}>
        <h1>You and the world market</h1>
        <p>What if you had put the same money, on the same days, in a fund that follows the whole world?</p>
      </NoteHead>
      {!c || c.length < 2 || !end
        ? <p className="empty">{points.length < 2 ? "This needs prices for at least two days."
          : "The world fund has no prices yet. They load with your free Twelve Data key."}</p>
        : <>
          <Chart title="Same money, two routes" main="Yours" other="World fund" colors={colors} points={c.map((q) => ({ date: q.date, main: q.value, parts: q.parts, other: q.benchmark }))} />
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
