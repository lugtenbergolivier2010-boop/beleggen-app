import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DeckContext, PageContext, still, type DeckMotion } from "./motion";

interface Props { id: string; names: string[]; head?: ReactNode; go?: { page: number }; children: ReactNode[] }

/** So that going back from a holding returns to the page it was opened from. */
const lastPage: Record<string, number> = {};

/** Pages side by side, swiped or picked by name. A bar under the names slides along to the page on screen. */
export function Deck({ id, names, head, go, children }: Props) {
  const strip = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null), rail = useRef<HTMLDivElement>(null), deck = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(lastPage[id] ?? 0);
  const listeners = useRef(new Set<Parameters<DeckMotion["listen"]>[0]>());
  const motion = useMemo<DeckMotion>(() => ({
    position: lastPage[id] ?? 0,
    listen: (f) => { listeners.current.add(f); return () => { listeners.current.delete(f); }; },
  }), [id]);

  useEffect(() => {
    const el = strip.current!;
    let frame = 0;
    const place = () => {
      const tabs = rail.current!.querySelectorAll("button"), n = Math.max(0, Math.min(names.length - 1, motion.position));
      const middle = (b: HTMLElement) => b.offsetLeft + b.offsetWidth / 2, a = middle(tabs[Math.floor(n)]!), z = middle(tabs[Math.ceil(n)]!);
      // Halfway between two names the bar is stretched.
      bar.current!.style.transform = `translateX(${a + (z - a) * (n % 1)}px) scaleX(${1 + 1.2 * Math.sin(Math.PI * (n % 1))})`;
      if (!still()) [...el.children].forEach((c, n) => {
        const off = Math.max(-1, Math.min(1, n - motion.position)), s = (c as HTMLElement).style;
        s.setProperty("--off", off.toFixed(3)); s.setProperty("--far", Math.abs(off).toFixed(3));
      });
    };
    const run = () => {
      frame = 0;
      const position = el.scrollLeft / Math.max(1, el.clientWidth), moved = position - motion.position;
      motion.position = position;
      place();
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
    const fit = new ResizeObserver(() => { el.scrollTo({ left: (lastPage[id] ?? 0) * el.clientWidth, behavior: "instant" }); place(); });
    fit.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("scroll", down, { passive: true, capture: true });
    return () => { cancelAnimationFrame(frame); el.removeEventListener("scroll", down, { capture: true }); fit.disconnect(); el.removeEventListener("scroll", onScroll); };
  }, [id, motion, names.length]);

  const show = (n: number) => strip.current!.scrollTo({ left: n * strip.current!.clientWidth, behavior: still() ? "instant" : "smooth" });
  useEffect(() => { if (go) show(go.page); }, [go]);

  return (
    <DeckContext value={motion}>
      <div className="deck" ref={deck}>
        <div className="rail" ref={rail} role="group" aria-label="Pages">
          <i ref={bar} className="bar" aria-hidden="true" />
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
