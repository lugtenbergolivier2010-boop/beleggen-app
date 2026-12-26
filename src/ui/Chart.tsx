import { useEffect, useRef, useState } from "react";
import { cash, day } from "./format";
import { useArrive } from "./motion";

export interface ChartPoint { date: string; main: number; parts: Record<string, number>; other: number }
interface Props { points: ChartPoint[]; colors: Record<string, string>; title: string; main: string; other: string; stepped?: boolean }

const PITCH = 5, COIN = 44;

function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setBox({ w: Math.round(e!.contentRect.width), h: Math.round(e!.contentRect.height) }));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return [ref, box] as const;
}

/** At most `max` points, always with the last one. */
const thin = (points: ChartPoint[], max: number) => {
  const every = Math.ceil(points.length / Math.max(1, max));
  return points.filter((_, n) => (points.length - 1 - n) % every === 0);
};

/** One stacked bar a day in the colours of the notes, from zero. Rolling the coin below it goes back in time. */
export function Chart({ points, colors, title, main, other, stepped }: Props) {
  const [ref, { w, h }] = useBox();
  const figure = useRef<HTMLElement>(null);
  const [at, setAt] = useState<number | null>(null);
  useArrive((p) => figure.current!.style.setProperty("--p", String(p)));
  const shown = thin(points, Math.floor((w || 390) / PITCH));
  const last = shown.length - 1;
  const i = Math.min(at ?? last, last);
  const p = shown[i]!;
  const top = Math.max(...shown.map((q) => Math.max(q.main, q.other))) * 1.04;
  const slot = w / shown.length, bar = Math.max(1.5, Math.min(slot * 0.64, slot - 1.5));
  const y = (v: number) => 6 + (1 - v / top) * (h - 6);
  const line = shown.map((q, n) => stepped
    ? `${n === 0 ? "M0," : "V"}${y(q.other)}H${(n + 1) * slot}`
    : `${n === 0 ? "M" : "L"}${(n + 0.5) * slot},${y(q.other)}`).join("");
  const coinX = (i / last) * (w - 40 - COIN);

  return (
    <figure className="chart" ref={figure}>
      <figcaption>
        <h2>{title}</h2>
        <dl className="readout">
          <div><dt><i className="key bars" />{main}</dt><dd>{cash(p.main)}</dd></div>
          <div><dt><i className="key line" />{other}</dt><dd>{cash(p.other)}</dd></div>
        </dl>
      </figcaption>
      <div className="plot" ref={ref}>
        {w > 0 && h > 0 && (
          <svg width={w} height={h} aria-hidden="true">
            {shown.map((q, n) => {
              let sum = 0;
              return <g key={q.date} opacity={at === null || n === i ? 1 : 0.38}
                style={{ transformOrigin: `0 ${h}px`, transform: `scaleY(clamp(0, var(--p) * 2.2 - ${((n / shown.length) * 1.2).toFixed(3)}, 1))` }}>
                {Object.keys(colors).filter((id) => q.parts[id]).map((id) => {
                  const from = y(sum), to = y(sum += q.parts[id]!);
                  return <rect key={id} x={n * slot + (slot - bar) / 2} y={to} width={bar} height={from - to} fill={colors[id]} />;
                })}
              </g>;
            })}
            <path className="edge" pathLength={1} d={line} /><path className="other" pathLength={1} d={line} />
          </svg>
        )}
      </div>
      <div className="time">
        <span className="slot" />
        <i className="roller" aria-hidden="true" style={{ transform: `translateX(${coinX}px) rotate(${coinX / (COIN / 2)}rad)` }}>€</i>
        <input type="range" min={0} max={last} value={i} onChange={(e) => setAt(Number(e.target.value))}
          aria-label={`${title}, pick a date`}
          aria-valuetext={`${day(p.date)}: ${main} ${cash(p.main)}, ${other} ${cash(p.other)}`} />
      </div>
      <p className="when"><span>{at === null ? "Roll the coin to go back in time" : day(p.date)}</span>
        {at !== null && at !== last && <button type="button" className="text" onClick={() => setAt(null)}>Back to today</button>}</p>
    </figure>
  );
}
