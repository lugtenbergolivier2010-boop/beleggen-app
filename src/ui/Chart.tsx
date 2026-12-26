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

/** Two lines with the gap filled: green where the first is higher, red where it is lower. A range input on top handles touch, mouse and keyboard. */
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
  const over = line((q) => q.main);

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
            <clipPath id="over-other"><path d={`${under}V0H${x(0)}Z`} /></clipPath>
            <clipPath id="over-main"><path d={`${over}V0H${x(0)}Z`} /></clipPath>
            <path className="gap up" clipPath="url(#over-other)" d={`${over}V${H - BOTTOM}H${x(0)}Z`} />
            <path className="gap down" clipPath="url(#over-main)" d={`${under}V${H - BOTTOM}H${x(0)}Z`} />
            <line className="axis" x1="0" x2={w} y1={H - BOTTOM} y2={H - BOTTOM} />
            <path className="other" d={under} />
            <path className="main" d={over} />
            <line className="cursor" x1={x(i)} x2={x(i)} y1={TOP} y2={H - BOTTOM} />
            <rect x={Math.min(w - 10, Math.max(1, x(i) - 5))} y={y(p.main) - 5} width="9" height="9" />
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
