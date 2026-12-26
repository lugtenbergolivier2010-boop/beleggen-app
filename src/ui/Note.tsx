import { useRef } from "react";
import type { Holding } from "../calc/portfolio";
import { Engraving } from "./Engraving";
import { cash, count, moment, pct, sentence, signedCash, signedPct } from "./format";
import { useEnter } from "./motion";
import { sign } from "./notes";

const SMALL = 132, EXTRA = 150;

/** A holding as a banknote. The larger its share, the taller the note. */
export function Note({ h, color }: { h: Holding; color: string }) {
  const i = h.instrument;
  const height = Math.round(SMALL + EXTRA * (h.weight ?? 0));
  const ref = useRef<HTMLLIElement>(null);
  // Hinged at its top edge, the note falls flat while it is scrolled into view.
  useEnter(ref, 0.42, (p) => {
    const up = (1 - p) ** 1.6;
    ref.current!.style.setProperty("--turn", `${-74 * up}deg`);
    ref.current!.style.setProperty("--shade", String(0.62 * up));
  });
  return (
    <li ref={ref}>
      <a className="note" href={`#/holding/${encodeURIComponent(i.id)}`} style={{ background: color, minHeight: height }}>
        <Engraving glyph={sign[i.currency]} inks={[{ color: "#000", share: 1 }]} height={height} size={height * 1.12} x={0.8} gap={5} fade="left" />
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
