import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DeckContext, PageContext, still, type DeckMotion } from "./motion";

interface Props { id: string; names: string[]; mark?: string; light?: string; head?: ReactNode; foot?: ReactNode; go?: { page: number }; children: ReactNode[] }

const COIN = 30;
/** So that going back from a holding returns to the page it was opened from. */
const lastPage: Record<string, number> = {};

/** Pages side by side, swiped or picked by name. A coin rolls along to the page on screen. */
export function Deck({ id, names, mark = "€", light, head, foot, go, children }: Props) {
  const strip = useRef<HTMLDivElement>(null), coin = useRef<HTMLElement>(null), rail = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(lastPage[id] ?? 0);
  const listeners = useRef(new Set<Parameters<DeckMotion["listen"]>[0]>());
  const motion = useMemo<DeckMotion>(() => ({
    position: lastPage[id] ?? 0,
    listen: (f) => { listeners.current.add(f); return () => { listeners.current.delete(f); }; },
  }), [id]);

  useEffect(() => {
    const el = strip.current!;
    let frame = 0;
    const roll = () => {
      const track = rail.current!.clientWidth, slot = track / names.length;
      const x = (motion.position + 0.5) * slot - COIN / 2;
      // Close to one turn for each circumference travelled, in whole turns so that the sign is upright on every page.
      coin.current!.style.transform = `translateX(${x}px) rotate(${motion.position * Math.max(1, Math.round(slot / (Math.PI * COIN)))}turn)`;
    };
    const run = () => {
      frame = 0;
      const position = el.scrollLeft / Math.max(1, el.clientWidth), moved = position - motion.position;
      motion.position = position;
      roll();
      listeners.current.forEach((f) => f(position, moved));
      const now = Math.round(position);
      lastPage[id] = now;
      setPage(now);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(run); };
    const fit = new ResizeObserver(() => { el.scrollTo({ left: (lastPage[id] ?? 0) * el.clientWidth, behavior: "instant" }); roll(); });
    fit.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => { cancelAnimationFrame(frame); fit.disconnect(); el.removeEventListener("scroll", onScroll); };
  }, [id, motion, names.length]);

  const show = (n: number) => strip.current!.scrollTo({ left: n * strip.current!.clientWidth, behavior: still() ? "instant" : "smooth" });
  useEffect(() => { if (go) show(go.page); }, [go]);

  return (
    <DeckContext value={motion}>
      <div className="deck" style={light ? { "--coin": light } as CSSProperties : undefined}>
        {head}
        <div className="strip" ref={strip}>
          {names.map((name, n) => (
            <section key={name} className="page" aria-label={name}><PageContext value={n}>{children[n]}</PageContext></section>))}
        </div>
        <div className="rail" ref={rail} role="group" aria-label="Pages">
          <i ref={coin} className="roller" aria-hidden="true">{mark}</i>
          {names.map((name, n) => (
            <button key={name} type="button" aria-current={n === page ? "true" : undefined} onClick={() => show(n)}>{name}</button>))}
        </div>
        {foot}
      </div>
    </DeckContext>
  );
}
