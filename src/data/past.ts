import { useEffect, useState } from "react";
import { addDays } from "../calc/time";
import type { Daily, Instrument } from "../types";
import { shared } from "./refresh";
import { closes, message } from "./sources";

interface Past { day: string; prices: Daily; problem: string }
/** Only kept while the app is open: five years for each share would fill the phone. */
const kept = new Map<string, Past>();

/** Five years of closes with splits worked in, asked for when a share is opened. Undefined while they load. */
export function usePast(i: Instrument, key: string, today: string): Past | undefined {
  const [, redraw] = useState(0);
  const past = kept.get(i.id), fresh = past?.day === today;
  useEffect(() => {
    if (i.market !== "US" || !key || fresh) return;
    let gone = false, timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      if (!shared.take()) { timer = setTimeout(() => void ask(), shared.wait + 200); return; }
      const put = (prices: Daily, problem: string) => { kept.set(i.id, { day: today, prices, problem }); if (!gone) redraw((n) => n + 1); };
      try { put(await closes(i.ticker, addDays(today, -5 * 365 - 8), key, "splits"), ""); } catch (e) { put({}, message(e, i.ticker)); }
    };
    void ask();
    return () => { gone = true; clearTimeout(timer); };
  }, [i.id, i.market, i.ticker, key, today, fresh]);
  return past;
}
