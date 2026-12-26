import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { dealsIn, RANGES, rise, riseAt, type Moment, type Range, type View, type Views } from "../calc/view";
import type { Currency, Tx } from "../types";
import { cash, direction, signedCash, signedPct, when } from "./format";
import { useArrive } from "./motion";
import { COIN, fit, Plot, scale } from "./plot";
import { ticks } from "./ticks";

interface Props {
  title: string;
  views: Views;
  /** What the chart follows: your money, the price of one share, or your money in a race with a fund. */
  kind: "money" | "price" | "race";
  mark?: string;
  currency?: Currency;
  /** Name of the longest range. */
  longest?: string;
  /** Purchases and sales are marked on the line. */
  txs?: Tx[];
  /** Why some ranges cannot be chosen yet. */
  missing?: ReactNode;
  /** What to say while there is nothing to draw. */
  empty: ReactNode;
}

const NAMES: Record<Range, string> = { hour: "Hour", day: "Day", week: "Week", month: "Month", year: "Year", all: "All" };

const KEY = "beleggen.range";
let chosen: Range = (() => { try { return RANGES.find((r) => r === localStorage.getItem(KEY)) ?? "month"; } catch { return "month"; } })();
const choose = (r: Range) => { chosen = r; try { localStorage.setItem(KEY, r); } catch { /* only for next time */ } };

const gainOf = (m: Moment) => m.main - m.other;

/** The gain over a range as a small line, so each button shows what it opens. */
export function Spark({ view, w: W = 40, h: H = 14, area }: { view: View; w?: number; h?: number; area?: boolean }) {
  const m = view.moments, every = Math.ceil(m.length / W);
  const points = m.filter((_, i) => (m.length - 1 - i) % every === 0);
  const gains = points.map(gainOf), low = Math.min(...gains), high = Math.max(...gains);
  const x0 = points[0]!.x, wide = points.at(-1)!.x - x0 || 1, tall = high - low || 1;
  const d = points.map((p, i) => `${i ? "L" : "M"}${(((p.x - x0) / wide) * W).toFixed(1)},${(1 + (1 - (gains[i]! - low) / tall) * (H - 2)).toFixed(1)}`).join("");
  return <svg className={direction(gainOf(m.at(-1)!))} width={W} height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio={area ? "none" : undefined} aria-hidden="true">{area && <path className="area" d={`${d}L${W},${H + 60}L0,${H + 60}Z`} />}<path d={d} /></svg>;
}

export function Chart(p: Props) {
  if (RANGES.some((r) => p.views[r])) return <Drawn {...p} />;
  return <><h2>{p.title}</h2><p className="empty">{p.empty}</p><div className="ready"><i className="roller" aria-hidden="true">{p.mark ?? "€"}</i></div></>;
}

/**
 * What prices did to an amount over time, against leaving it alone or against a fund.
 * A coin lies on the line: it rolls in with the page, and rolling it back shows any earlier moment.
 */
function Drawn({ title, views, kind, mark = "€", currency = "EUR", longest = "All", txs, missing }: Props) {
  const [picked, setPicked] = useState(chosen);
  const [at, setAt] = useState<number | null>(null);
  const [{ w, h }, setBox] = useState({ w: 0, h: 0 });
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), coin = useRef<HTMLElement>(null);
  const plot = useRef<Plot | null>(null);
  const race = kind === "race";

  // The chosen range, or else the next one that has something to show.
  const order = RANGES.indexOf(picked);
  const range = [...RANGES.slice(order), ...RANGES.slice(0, order).reverse()].find((r) => views[r])!;
  const view = views[range]!;
  const m = view.moments, last = m.length - 1, i = Math.min(at ?? last, last), start = m[0]!, now = m[last]!, here = m[i]!;

  useEffect(() => {
    const p = plot.current = new Plot(canvas.current!, coin.current!, box.current!, !race);
    const o = new ResizeObserver(([e]) => {
      const next = { w: Math.round(e!.contentRect.width), h: Math.round(e!.contentRect.height) };
      p.size(next.w, next.h);
      setBox(next);
    });
    o.observe(box.current!);
    return () => { o.disconnect(); p.stop(); };
  }, [race]);
  const shown = useRef<Range | null>(null);
  useEffect(() => {
    plot.current!.show(view, shown.current !== null && shown.current !== range);
    shown.current = range;
  }, [view, range]);
  useEffect(() => { plot.current!.aim(at === null || at >= last ? null : m[at]!.x); }, [at, last, m]);
  useArrive((p) => plot.current?.arrive(p));

  const s = useMemo(() => (w && h ? scale(fit(view), w, h) : null), [view, w, h]);
  const nearest = (px: number) => {
    const t = s!.t(px);
    let best = 0;
    for (let n = 1; n < m.length; n++) if (Math.abs(m[n]!.x - t) < Math.abs(m[best]!.x - t)) best = n;
    return best === last ? null : best;
  };
  const pxOf = (e: { clientX: number }) => e.clientX - box.current!.getBoundingClientRect().left;
  const drag = useRef<number | null>(null);
  const follow = (e: { clientX: number }) => { const px = pxOf(e) - drag.current!; plot.current!.hold(px); setAt(nearest(px)); };

  const money = (n: number) => cash(n, currency);
  const gain = gainOf(here), way = direction(gain);
  const change = race
    ? way === "flat" ? "Level with the fund" : `${money(Math.abs(gain))} ${way === "up" ? "ahead" : "behind"}`
    : `${signedCash(gain, currency)}${here.money > 0 ? ` (${signedPct(gain / here.money)})` : ""}`;

  const deals = useMemo(() => dealsIn(view, txs ?? []), [view, txs]);
  const added = kind === "money" && !view.fresh ? deals.reduce((n, d) => n + (d.type === "buy" ? d.eur : -d.eur), 0) : 0;
  const period = i < last ? `${when(start.at)} to ${when(here.at)}`
    : race && !view.fresh ? `since ${when(start.at)}, both from ${money(start.main)}`
    : `since ${when(start.at)}${direction(added) === "flat" ? "" : `, not counting ${money(Math.abs(added))} you ${added > 0 ? "added" : "took out"}`}`;

  // One dot where several would touch, and none at all when they would fill the line.
  const dots = s ? deals.reduce<{ px: number; type: string }[]>((all, d) => {
    const px = s.x(d.x);
    return all.length && px - all.at(-1)!.px < 13 ? all : [...all, { px, type: d.type }];
  }, []) : [];
  const seen = dots.length > 14 ? [] : dots;

  const top = m.reduce((a, b) => (rise(b, "main") > rise(a, "main") ? b : a)), low = m.reduce((a, b) => (rise(b, "main") < rise(a, "main") ? b : a));
  const marks = !s || race ? [] : [[top, "High", -1] as const, [low, "Low", 1] as const]
    .filter(([p]) => p !== start && s.x(p.x) < s.right - 56 && Math.abs(s.y(rise(p, "main")) - s.y(0)) > 18);
  // The name of the level line goes where the drawing leaves it room: at the start, or at the end when it tells what was put in.
  const level = !view.fresh ? `Start ${money(start.base)}` : now.base > 0 ? `Put in ${money(now.base)}` : "Break-even", wide = level.length * 6.2;
  const spots = !s || race ? [] : [[s.left, 1], [s.left, -1], [s.right - 24 - wide, 1], [s.right - 24 - wide, -1]] as const;
  const spot = [...(view.fresh ? [...spots].reverse() : spots)].find(([x, side]) =>
    Array.from({ length: 9 }, (_, n) => (s!.y(riseAt(view, s!.t(x + (n / 8) * wide), "main")) - s!.y(0)) * side).every((over) => over < 5));

  return (
    <figure className="chart">
      <figcaption>
        <h2>{title}</h2>
        {race
          ? <dl className="readout"><div><dt><i className="key" />You</dt><dd>{money(here.main)}</dd></div><div><dt><i className="key other" />World fund</dt><dd>{money(here.other)}</dd></div></dl>
          : <p className="amount">{money(here.main)}</p>}
        <p className={`change ${way}`}>{change}</p>
        <p className="small">{period}</p>
      </figcaption>
      <div className="ranges" role="group" aria-label="Period">
        {RANGES.map((r) => (
          <button key={r} type="button" aria-pressed={r === range} disabled={!views[r]} onClick={() => { choose(r); setPicked(r); setAt(null); }}>
            {views[r] ? <Spark view={views[r]} /> : <svg width={40} height={14} aria-hidden="true" />}{r === "all" ? longest : NAMES[r]}</button>))}
      </div>
      <div className="plot" ref={box} onClick={(e) => { if (s && drag.current === null) setAt(nearest(pxOf(e))); }}
        onPointerMove={(e) => { if (s && e.pointerType === "mouse" && drag.current === null) setAt(nearest(pxOf(e))); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse" && drag.current === null) setAt(null); }}>
        {s && ticks(view).map((t) => { const x = s.x(t.x); return x >= s.left - 1 && x < s.right - 30 && <span key={t.x} className="tick" style={{ left: x }}>{t.label}</span>; })}
        <canvas ref={canvas} aria-hidden="true" />
        {marks.map(([p, name, up]) => (
          <span key={name} className="mark" style={{ left: Math.min(s!.right - 48, Math.max(s!.left + 48, s!.x(p.x))), top: s!.y(rise(p, "main")) + up * 14 }}>
            {name} {kind === "price" ? money(p.main) : signedCash(rise(p, "main"), currency)}</span>))}
        {spot && <span className="mark level" style={{ left: spot[0], top: s!.y(0) + spot[1] * 13 }}>{level}</span>}
        {seen.map((d) => <i key={d.px} className={`deal ${d.type}`} style={{ left: d.px, top: s!.y(riseAt(view, s!.t(d.px), "main")) }} />)}
        <input className="hidden" type="range" min={0} max={last} value={i} onChange={(e) => setAt(Number(e.target.value) === last ? null : Number(e.target.value))}
          aria-label={`${title}, pick a moment`} aria-valuetext={`${when(here.at)}: ${money(here.main)}, ${change}`} />
        <i ref={coin} className="roller onLine" aria-hidden="true" style={{ width: COIN * 2, height: COIN * 2 }}
          onPointerDown={(e) => { const b = e.currentTarget.getBoundingClientRect(); drag.current = e.clientX - (b.left + b.width / 2); e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (drag.current !== null) follow(e); }}
          onPointerUp={() => { plot.current!.hold(null); setTimeout(() => { drag.current = null; }); }}
          onPointerCancel={() => { plot.current!.hold(null); drag.current = null; }}>{mark}</i>
      </div>
      <div className="hint">{at !== null ? <button type="button" className="text" onClick={() => setAt(null)}>Back to now</button> : <span>{missing ?? "Roll the coin to look back"}</span>}
        {(["buy", "sell"] as const).map((t) => seen.some((d) => d.type === t) && <span key={t} className="legend"><i className={`deal ${t}`} />{t === "buy" ? "Bought" : "Sold"}</span>)}</div>
    </figure>
  );
}
