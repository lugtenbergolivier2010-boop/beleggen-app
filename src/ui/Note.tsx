import { useRef } from "react";
import type { Holding } from "../calc/portfolio";
import { Engraving } from "./Engraving";
import { cash, count, moment, pct, sentence, signedCash, signedPct } from "./format";
import { useArrive } from "./motion";
import { sign } from "./notes";

const SMALL = 132, EXTRA = 150;

/** A holding as a banknote. The larger its share, the taller the note. */
export function Note({ h, color, index }: { h: Holding; color: string; index: number }) {
  const i = h.instrument;
  const height = Math.round(SMALL + EXTRA * (h.weight ?? 0));
  const ref = useRef<HTMLLIElement>(null);
  // Dealt like banknotes on a table: each next one arrives a little later.
  useArrive((p) => {
    const mine = Math.min(1, Math.max(0, p * 1.5 - 0.14 * Math.min(index, 3)));
    const left = (1 - mine) ** 1.5, el = ref.current!;
    el.style.setProperty("--slide", `${left * 74}%`);
    el.style.setProperty("--spin", `${left * (index % 2 ? -17 : 13)}deg`);
    el.style.setProperty("--turn", `${left * -58}deg`);
    el.style.setProperty("--shade", String(left * 0.5));
  });
  return (
    <li ref={ref}>
      <a className="note" href={`#/holding/${encodeURIComponent(i.id)}`} style={{ background: color, minHeight: height }}>
        <Engraving glyph={sign[i.currency]} inks={[{ color: "#000", share: 1 }]} height={height} size={1} x={0.8} gap={4.4} fade="left" />
        <span className="who"><b translate="no">{i.ticker}</b><span>{i.name}</span></span>
        <span className="worth">
          <b>{cash(h.value)}</b>
          {h.unrealized !== null && <span className="move">{signedCash(h.unrealized)} ({signedPct(h.gainPct)})</span>}
          <span>{count(h.qty)} × {cash(h.price?.value ?? null, i.currency)}{h.price && `, ${moment(h.price.asOf)}`}</span>
          {h.flags.length > 0 && <span className="flags">{sentence(h.flags)}</span>}
        </span>
        {h.weight !== null && <span className="part">{pct(h.weight)}</span>}
        <span className="shade" />
      </a>
    </li>
  );
}
