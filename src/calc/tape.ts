import type { Tape } from "../types";
import { SESSION, tradingTime } from "./time";

/** Sessions kept minute by minute, and the total number kept. */
const FINE = 2, KEPT = 7;
/** Older sessions keep one price for each half hour. */
const COARSE = 30;

/** Both tapes in one. Where they have the same minute, the new price counts. */
export function splice(old: Tape, more: Tape): Tape {
  const all = new Map(old);
  for (const [t, v] of more) all.set(t, v);
  return [...all].sort((a, b) => a[0] - b[0]);
}

/** Drops what no chart uses, so a year of use does not fill the phone. */
export function trim(tape: Tape): Tape {
  const at = tape.map(([t]) => tradingTime(t));
  // The end of a session has the number of the next one, so it is taken a little earlier.
  const session = at.map((x) => Math.ceil(x) - 1);
  const days = [...new Set(session)];
  const fine = days.at(-FINE) ?? -Infinity, first = days.at(-KEPT) ?? -Infinity;
  const half = (i: number) => Math.ceil((at[i]! * SESSION) / COARSE - 1e-4);
  return tape.filter((_, i) => session[i]! >= first
    && (session[i]! >= fine || i === tape.length - 1 || half(i) !== half(i + 1)));
}

/** The last price at or before a minute. */
export function priceAt(tape: Tape | undefined, minute: number): number | null {
  if (!tape) return null;
  let low = 0, high = tape.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (tape[mid]![0] <= minute) low = mid + 1; else high = mid;
  }
  return low === 0 ? null : tape[low - 1]![1];
}
