import { timeWeightedReturn } from "../calc/series";
import type { State } from "../data/store";
import { useState } from "react";
import { Chart, Spark } from "./Chart";
import { Deck } from "./Deck";
import { Disclaimer } from "./Home";
import { NoteHead } from "./NoteHead";
import { cash, direction, signedCash, signedPct } from "./format";
import { useViews, whyEmpty, whyMissing } from "./useViews";

export function Compare({ state, today }: { state: State; today: string }) {
  const { views, close: { points } } = useViews(state, today, true);
  const [goTo, setGoTo] = useState<{ page: number }>();
  const end = views.all?.moments.at(-1);
  const twr = timeWeightedReturn(points);
  const why = state.keys.twelve && points.length > 1 ? "The world fund has no prices yet." : whyEmpty(state, true, "The comparison");
  return (
    <Deck id="compare" mark="%" names={["The score", "Over time"]} go={goTo}>
      <>
        <NoteHead glyph="%" size={0.38} y={0.66}>
          <h1>You against the world</h1>
          <p>The same money, on the same days, in a fund that follows the whole world.</p>
        </NoteHead>
        {end ? <dl className="lines">
          <div><dt>Your portfolio</dt><dd>{cash(end.main)}</dd></div>
          <div><dt>World fund</dt><dd>{cash(end.other)}</dd></div>
          <div className="sum"><dt>Difference</dt><dd className={direction(end.main - end.other)}>{signedCash(end.main - end.other)}</dd></div>
        </dl> : <p className="empty">{why}</p>}
        {twr !== null && points.length > 1 && <dl className="lines">
          <div><dt>Your return, deposits left out</dt><dd className={direction(twr, 0.0005)}>{signedPct(twr)}</dd></div>
        </dl>}
        {views.all && <button type="button" className="glance wide" onClick={() => setGoTo({ page: 1 })}><span>You against the fund, over time</span><Spark view={views.all} w={390} h={90} area /></button>}
        <p className="small" style={{ marginTop: 16 }}>World fund: Vanguard Total World Stock (VT), converted to euros, without its dividends. A few months say little, look at years.</p>
        <Disclaimer />
      </>
      <Chart title="Same money, two routes" kind="race" mark="%" views={views} empty={why} missing={whyMissing(state, views, true)} />
    </Deck>
  );
}
