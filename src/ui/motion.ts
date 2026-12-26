import { useEffect, type RefObject } from "react";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Calls `apply` with 0 when the element's top is at the bottom of the screen, up to 1 when it has
 * risen `over` of the screen height. Runs backwards when scrolling back.
 */
export function useEnter(ref: RefObject<HTMLElement | null>, over: number, apply: (p: number) => void): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (still()) return apply(1);
    let frame = 0;
    const run = () => {
      frame = 0;
      const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
      const p = (innerHeight - 68 - el.getBoundingClientRect().top) / (innerHeight * over);
      apply(atEnd ? 1 : Math.min(1, Math.max(0, p)));
    };
    const ask = () => { frame ||= requestAnimationFrame(run); };
    run();
    addEventListener("scroll", ask, { passive: true });
    addEventListener("resize", ask);
    return () => { cancelAnimationFrame(frame); removeEventListener("scroll", ask); removeEventListener("resize", ask); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
