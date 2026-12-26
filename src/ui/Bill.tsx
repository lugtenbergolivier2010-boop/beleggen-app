import { useId } from "react";

const W = 322, H = 161;

/** A closed curve that swells and narrows, the way banknotes are engraved. */
function rosette(cx: number, cy: number, r: number, petals: number, turns: number): string {
  let d = "";
  for (let k = 0; k < turns; k++) {
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * 2 * Math.PI, q = r * (0.66 + 0.34 * Math.cos(petals * a + (k / turns) * 2 * Math.PI));
      d += `${i ? "L" : "M"}${(cx + q * Math.cos(a)).toFixed(1)},${(cy + q * Math.sin(a)).toFixed(1)}`;
    }
    d += "Z";
  }
  return d;
}

/** Fine lines that cross in a regular band. */
function band(y: number, tall: number, lines: number): string {
  let d = "";
  for (let k = 0; k < lines; k++) for (let x = 0; x <= W; x += 6) d += `${x ? "L" : "M"}${x},${(y + tall * Math.sin(x / 26 + (k / lines) * 2 * Math.PI) * Math.cos(x / 97)).toFixed(1)}`;
  return d;
}

const arches = [58, 47, 36].map((r) => `M${W * 0.5 - r},${H}V${H - 58}a${r},${r} 0 0 1 ${2 * r},0V${H}`).join("");
const ROSETTE = rosette(W * 0.236, H * 0.5, 50, 8, 7), BAND = band(H * 0.5, 34, 9);

/** A made-up banknote: an arch, a rosette and a band of lines. It is no copy of a real one. */
export function Bill({ mark, copper, className = "" }: { mark: string; copper?: boolean; className?: string }) {
  const id = useId(), [a, b, c, line, ink] = copper ? ["#F7B48C", "#D9804F", "#A9552C", "#5A2509", "#3A1604"] : ["#5B82F0", "#3459C8", "#2343A4", "#BCD0FF", "#EAF1FF"];
  return (
    <svg className={`paper ${className}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset=".62" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient></defs>
      <rect x=".5" y=".5" width={W - 1} height={H - 1} rx="13" fill={`url(#${id})`} stroke={line} strokeOpacity=".5" />
      <g fill="none" stroke={line} strokeWidth=".7"><path d={BAND} opacity=".5" /><path d={ROSETTE} opacity=".7" /><path d={arches} opacity=".6" /></g>
      <g fill={ink} fontWeight="750" className="wide"><text x="15" y="25" fontSize="20">{mark}</text><text x={W - 16} y={H - 14} fontSize="19" textAnchor="end">{mark}</text><text x={W - 16} y="27" fontSize="24" textAnchor="end">{mark}</text></g>
    </svg>
  );
}

/** What is bought: one company as one block, or a fund as a grid of many small ones. */
export function KindArt({ kind }: { kind: "stock" | "etf" }) {
  const cells = Array.from({ length: 12 }, (_, i) => i);
  return (
    <svg className="kindArt" width="42" height="34" viewBox="0 0 42 34" aria-hidden="true">
      {kind === "stock"
        ? <><rect x="1" y="1" width="40" height="32" rx="5" className="face" /><path d="M7 24.5 14 18l5 4L28 11l7 4" className="line" /></>
        : cells.map((i) => <rect key={i} x={1 + (i % 4) * 10.4} y={1 + Math.floor(i / 4) * 11.2} width="8.6" height="9.4" rx="2" className={[0, 5, 6, 11, 3].includes(i) ? "face lit" : "face"} />)}
    </svg>
  );
}
