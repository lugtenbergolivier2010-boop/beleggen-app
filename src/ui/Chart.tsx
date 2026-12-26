import { useEffect, useRef, useState } from "react";
import { cash, day } from "./format";

export interface ChartPoint { date: string; main: number; other: number }
interface Props { points: ChartPoint[]; title: string; main: string; other: string; stepped?: boolean }

const H = 216, TOP = 12, BOTTOM = 28;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.round(e!.contentRect.width)));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Two lines with the gap between them filled. A range input on top handles touch, mouse and keyboard. */
export function Chart({ points, title, main, other, stepped }: Props) {
  const [ref, w] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const last = points.length - 1;
  const i = Math.min(at ?? last, last);
  const p = points[i]!;
  const all = points.flatMap((q) => [q.main, q.other]);
  const lo = Math.min(...all), hi = Math.max(...all);
  const pad = (hi - lo || hi * 0.1 || 1) * 0.12;
  const min = Math.max(0, lo - pad), max = hi + pad;
  const x = (n: number) => 1 + (n / last) * (w - 2);
  const y = (v: number) => TOP + (1 - (v - min) / (max - min)) * (H - TOP - BOTTOM);
  const line = (f: (q: ChartPoint) => number, step = false) =>
    points.map((q, n) => (n === 0 ? `M${x(0)},${y(f(q))}` : step ? `H${x(n)}V${y(f(q))}` : `L${x(n)},${y(f(q))}`)).join("");
  const under = line((q) => q.other, stepped);
  const up = points[last]!.main >= points[last]!.other;

  return (
    <figure className="chart">
      <figcaption>
        <h2>{title}</h2>
        <dl className="readout" aria-live="off">
          <div className="when"><dt className="hidden">Date</dt><dd>{day(p.date)}</dd></div>
          <div><dt><i className="key main" />{main}</dt><dd>{cash(p.main)}</dd></div>
          <div><dt><i className="key other" />{other}</dt><dd>{cash(p.other)}</dd></div>
        </dl>
      </figcaption>
      <div className="plot" ref={ref}>
        {w > 0 && (
          <svg width={w} height={H} aria-hidden="true">
            <path className={up ? "gap up" : "gap down"} fillRule="evenodd"
              d={`${line((q) => q.main)}V${H - BOTTOM}H${x(0)}Z${under}V${H - BOTTOM}H${x(0)}Z`} />
            <line className="axis" x1="0" x2={w} y1={H - BOTTOM} y2={H - BOTTOM} />
            <path className="other" d={under} />
            <path className="main" d={line((q) => q.main)} />
            <line className="cursor" x1={x(i)} x2={x(i)} y1={TOP} y2={H - BOTTOM} />
            <circle cx={Math.min(w - 5, Math.max(5, x(i)))} cy={y(p.main)} r="4" />
            <text x="16" y={H - 8}>{day(points[0]!.date)}</text>
            <text x={w / 2} y={H - 8} textAnchor="middle">Bottom = {cash(min)}</text>
            <text x={w - 16} y={H - 8} textAnchor="end">{day(points[last]!.date)}</text>
          </svg>
        )}
        <input type="range" min={0} max={last} value={i} onChange={(e) => setAt(Number(e.target.value))}
          aria-label={`${title}, pick a date`}
          aria-valuetext={`${day(p.date)}: ${main} ${cash(p.main)}, ${other} ${cash(p.other)}`} />
      </div>
    </figure>
  );
}
