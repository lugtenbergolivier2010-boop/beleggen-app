import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { DeckContext, PageContext, still, type DeckMotion } from "./motion";

interface Props { id: string; names: string[]; mark?: string; head?: ReactNode; go?: { page: number }; children: ReactNode[] }

const COIN = 21;
/** So that going back from a holding returns to the page it was opened from. */
let used = false; // the coin shows once that it can be dragged
const lastPage: Record<string, number> = {};

/** Pages side by side, swiped or picked by name. A coin rolls along to the page on screen. */
export function Deck({ id, names, mark = "€", head, go, children }: Props) {
  const strip = useRef<HTMLDivElement>(null), coin = useRef<HTMLElement>(null), rail = useRef<HTMLDivElement>(null), deck = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number; id: number } | null>(null), glide = useRef(0);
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
      const track = rail.current!.clientWidth - 2 * coin.current!.offsetLeft, slot = track / names.length;
      const x = (motion.position + 0.5) * slot - COIN / 2;
      // Close to one turn for each circumference travelled, in whole turns so that the sign is upright on every page.
      // Apart from each other, so that growing under a finger does not move the coin.
      coin.current!.style.translate = `${x}px`;
      coin.current!.style.rotate = `${motion.position * Math.max(1, Math.round(slot / (Math.PI * COIN)))}turn`;
      rail.current!.style.setProperty("--done", String((motion.position + 0.5) / names.length));
      if (!still()) [...el.children].forEach((c, n) => {
        const off = Math.max(-1, Math.min(1, n - motion.position)), s = (c as HTMLElement).style;
        s.setProperty("--off", off.toFixed(3)); s.setProperty("--far", Math.abs(off).toFixed(3));
      });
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
      down();
    };
    /** A page that is scrolled down passes under the names, and its sign stays behind. */
    const down = () => {
      const c = el.children[Math.round(motion.position)] as HTMLElement | undefined;
      if (!c) return;
      c.style.setProperty("--down", String(Math.max(0, Math.min(400, c.scrollTop))));
      deck.current!.toggleAttribute("data-down", c.scrollTop > 13);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(run); };
    const fit = new ResizeObserver(() => { el.scrollTo({ left: (lastPage[id] ?? 0) * el.clientWidth, behavior: "instant" }); roll(); });
    fit.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("scroll", down, { passive: true, capture: true });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(glide.current); el.removeEventListener("scroll", down, { capture: true }); fit.disconnect(); el.removeEventListener("scroll", onScroll); };
  }, [id, motion, names.length]);

  const show = (n: number) => strip.current!.scrollTo({ left: n * strip.current!.clientWidth, behavior: still() ? "instant" : "smooth" });
  useEffect(() => { if (go) show(go.page); }, [go]);

  /** The coin takes the pages along: one place on the line is one page. */
  const grab = (e: PointerEvent<HTMLElement>) => {
    cancelAnimationFrame(glide.current);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, from: motion.position, id: e.pointerId };
    strip.current!.style.scrollSnapType = "none";
    used = true;
    rail.current!.setAttribute("data-held", "");
    rail.current!.classList.add("used");
  };
  const pull = (e: PointerEvent<HTMLElement>) => {
    const g = drag.current, el = strip.current!;
    if (!g || g.id !== e.pointerId) return;
    const slot = (rail.current!.clientWidth - 2 * coin.current!.offsetLeft) / names.length;
    el.scrollLeft = Math.max(0, Math.min(names.length - 1, g.from + (e.clientX - g.x) / slot)) * el.clientWidth;
  };
  const drop = (e: PointerEvent<HTMLElement>) => {
    const g = drag.current, el = strip.current!;
    if (!g || g.id !== e.pointerId) return;
    drag.current = null;
    rail.current!.removeAttribute("data-held");
    // A quarter of the way is enough to roll on to the next page.
    const start = el.scrollLeft / el.clientWidth, way = start - g.from;
    const to = Math.max(0, Math.min(names.length - 1, way > 0 ? Math.floor(start + 0.75) : Math.ceil(start - 0.75)));
    const began = performance.now(), time = still() ? 1 : 340;
    const roll = () => {
      const t = Math.min(1, (performance.now() - began) / time);
      el.scrollLeft = (start + (to - start) * (1 - (1 - t) ** 3)) * el.clientWidth;
      if (t < 1) glide.current = requestAnimationFrame(roll); else el.style.scrollSnapType = "";
    };
    glide.current = requestAnimationFrame(roll);
  };

  return (
    <DeckContext value={motion}>
      <div className="deck" ref={deck}>
        <div className={`rail ${used ? "used" : ""}`} ref={rail} role="group" aria-label="Pages">
          <i ref={coin} className="roller" aria-hidden="true" onPointerDown={grab} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}>{mark}</i>
          {names.map((name, n) => (
            <button key={name} type="button" aria-current={n === page ? "true" : undefined} onClick={() => show(n)}>{name}</button>))}
        </div>
        {head}
        <div className="strip" ref={strip}>
          {names.map((name, n) => (
            <section key={name} className="page" aria-label={name}><PageContext value={n}>{children[n]}</PageContext></section>))}
        </div>
      </div>
    </DeckContext>
  );
}
