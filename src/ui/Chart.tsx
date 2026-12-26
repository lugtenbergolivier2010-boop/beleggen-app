import { useEffect, useRef, useState } from "react";
import { cash, day } from "./format";
import { useEnter } from "./motion";

export interface ChartPoint { date: string; main: number; parts: Record<string, number>; other: number }
interface Props { points: ChartPoint[]; colors: Record<string, string>; title: string; main: string; other: string; stepped?: boolean }

const H = 232, TOP = 8, BOTTOM = 26, PITCH = 5;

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

/** At most `max` points, always with the last one. */
const thin = (points: ChartPoint[], max: number) => {
  const every = Math.ceil(points.length / Math.max(1, max));
  return points.filter((_, n) => (points.length - 1 - n) % every === 0);
};

/** One stacked bar a day in the colours of the notes, from zero, with a white line for the comparison. */
export function Chart({ points, colors, title, main, other, stepped }: Props) {
  const [ref, w] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const shown = thin(points, Math.floor((w || 390) / PITCH));
  // Bars grow from left to right while the chart is scrolled into view.
  useEnter(ref, 0.45, (p) => ref.current!.style.setProperty("--p", String(p)));
  const last = shown.length - 1;
  const i = Math.min(at ?? last, last);
  const p = shown[i]!;
  const top = Math.max(...shown.map((q) => Math.max(q.main, q.other))) * 1.04;
  const slot = w / shown.length, bar = Math.max(1.5, Math.min(slot * 0.64, slot - 1.5));
  const y = (v: number) => TOP + (1 - v / top) * (H - TOP - BOTTOM);
  const line = shown.map((q, n) => stepped
    ? `${n === 0 ? "M0," : "V"}${y(q.other)}H${(n + 1) * slot}`
    : `${n === 0 ? "M" : "L"}${(n + 0.5) * slot},${y(q.other)}`).join("");

  return (
    <figure className="chart">
      <figcaption>
        <h2>{title}</h2>
        <dl className="readout">
          <div><dt><i className="key bars" />{main}</dt><dd>{cash(p.main)}</dd></div>
          <div><dt><i className="key line" />{other}</dt><dd>{cash(p.other)}</dd></div>
          <div className="when"><dt className="hidden">Date</dt><dd>{day(p.date)}</dd></div>
        </dl>
      </figcaption>
      <div className="plot" ref={ref}>
        {w > 0 && (
          <svg width={w} height={H} aria-hidden="true">
            {shown.map((q, n) => {
              let sum = 0;
              return <g key={q.date} opacity={at === null || n === i ? 1 : 0.42}
                style={{ transform: `scaleY(clamp(0, var(--p) * 2 - ${(n / shown.length).toFixed(3)}, 1))` }}>
                {Object.keys(colors).filter((id) => q.parts[id]).map((id) => {
                  const from = y(sum), to = y(sum += q.parts[id]!);
                  return <rect key={id} x={n * slot + (slot - bar) / 2} y={to} width={bar} height={from - to} fill={colors[id]} />;
                })}
              </g>;
            })}
            <path className="edge" pathLength={1} d={line} /><path className="other" pathLength={1} d={line} />
            <text x="20" y={H - 6}>{day(shown[0]!.date)}</text>
            <text x={w - 20} y={H - 6} textAnchor="end">{day(shown[last]!.date)}</text>
          </svg>
        )}
        <input type="range" min={0} max={last} value={i} onChange={(e) => setAt(Number(e.target.value))} onBlur={() => setAt(null)}
          aria-label={`${title}, pick a date`}
          aria-valuetext={`${day(p.date)}: ${main} ${cash(p.main)}, ${other} ${cash(p.other)}`} />
      </div>
    </figure>
  );
}
