import { createContext, useContext, useEffect } from "react";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

type Listener = (position: number, moved: number) => void;
/** Where a deck of pages is: 1.5 is halfway between the second and the third page. */
export interface DeckMotion { position: number; listen: (f: Listener) => () => void }

export const DeckContext = createContext<DeckMotion | null>(null);
export const PageContext = createContext(0);

/** Calls `apply` with 0 while the page is off screen, up to 1 when it is in place. Follows the finger both ways. */
export function useArrive(apply: (p: number) => void): void {
  const deck = useContext(DeckContext), page = useContext(PageContext);
  useEffect(() => {
    if (!deck || still()) return apply(1);
    const at = (position: number) => apply(Math.min(1, Math.max(0, 1.06 - Math.abs(position - page) * 1.06)));
    at(deck.position);
    return deck.listen(at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deck, page]);
}
