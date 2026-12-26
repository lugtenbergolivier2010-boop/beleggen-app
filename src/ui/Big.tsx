import type { CSSProperties } from "react";
import { cash } from "./format";

/** A euro amount whose digits roll to their new place when the price changes. */
export function Big({ value }: { value: number | null }) {
  const text = value === null ? "€ …" : cash(value), dot = text.lastIndexOf(".");
  const chars = [...text];
  return (
    <p className="value" style={{ "--chars": chars.length } as CSSProperties}><span className="hidden">{value === null ? "Not known yet" : text}</span>
      <span aria-hidden="true">{chars.map((ch, i) => {
        const place = chars.length - i; // counted from the cents, so €99 to €100 keeps its columns
        const small = dot >= 0 && i >= dot ? "cent" : "";
        return /\d/.test(ch)
          ? <span key={place} className={`wheel ${small}`}><span style={{ transform: `translateY(${-10 * Number(ch)}%)` }}>{"0123456789".split("").map((n) => <i key={n}>{n}</i>)}</span></span>
          : <span key={place} className={small}>{ch}</span>;
      })}</span></p>
  );
}
