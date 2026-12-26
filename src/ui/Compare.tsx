import { compare, timeWeightedReturn, valueSeries } from "../calc/series";
import type { State } from "../data/store";
import { Chart } from "./Chart";
import { Deck } from "./Deck";
import { Disclaimer } from "./Home";
import { NoteHead } from "./NoteHead";
import { noteColor } from "./notes";
import { cash, direction, signedCash, signedPct } from "./format";

export function Compare({ state, today }: { state: State; today: string }) {
  const points = valueSeries(state.user, state.market, today);
  const c = compare(points, state.market);
  const end = c?.at(-1);
  const twr = timeWeightedReturn(points);
  const colors = Object.fromEntries(Object.keys(state.user.instruments).map((id) => [id, noteColor(state.user, id)]));
  const ready = c && c.length > 1 && end;
  return (
    <Deck id="compare" mark="%" names={["The score", "Day by day"]}>
      <>
        <NoteHead color="#FF8CC6" glyph="%" height={320}>
          <h1>You and the world market</h1>
          <p>The same money, on the same days, in a fund that follows the whole world.</p>
        </NoteHead>
        {ready ? <dl className="lines">
          <div><dt>Your portfolio</dt><dd>{cash(end.value)}</dd></div>
          <div><dt>World fund</dt><dd>{cash(end.benchmark)}</dd></div>
          <div className="sum"><dt>Difference</dt><dd className={direction(end.value - end.benchmark)}>{signedCash(end.value - end.benchmark)}</dd></div>
        </dl> : <p className="empty">{points.length < 2 ? "This needs prices for at least two days."
          : "The world fund has no prices yet. They load with your free Twelve Data key."}</p>}
        {twr !== null && points.length > 1 && <dl className="lines">
          <div><dt>Your return, deposits left out</dt><dd className={direction(twr, 0.0005)}>{signedPct(twr)}</dd></div>
        </dl>}
        <p className="small next">World fund: Vanguard Total World Stock (VT), converted to euros, without its dividends. A few months say little, look at years.</p>
        <Disclaimer />
      </>
      {ready
        ? <Chart title="Same money, two routes" main="Yours" other="World fund" colors={colors} points={c.map((q) => ({ date: q.date, main: q.value, parts: q.parts, other: q.benchmark }))} />
        : <><h2>Same money, two routes</h2><p className="empty">The chart appears together with the first world fund prices.</p></>}
    </Deck>
  );
}
