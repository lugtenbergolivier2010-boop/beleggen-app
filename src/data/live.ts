import { isoDay, usMarketOpen } from "../calc/time";
import { NO_CONNECTION, refreshQuotes, refreshSeries, summary } from "./refresh";
import { getState, patchMarket, set } from "./store";

const EVERY = 60_000;
let again = false;
let later: ReturnType<typeof setTimeout> | undefined;

const visible = () => document.visibilityState === "visible";

/** `asked`: someone tapped the button, so minutes are also asked when the last ones are recent. */
export async function refresh(asked = false): Promise<void> {
  if (getState().busy) { again = true; return; }
  if (!navigator.onLine) return set({ problems: [NO_CONNECTION] });
  clearTimeout(later);
  set({ busy: true });
  const { user, keys } = getState(), now = new Date();
  const quotes = await refreshQuotes(user, keys, patchMarket);
  const series = await refreshSeries(user, getState().market, keys, isoDay(now), Math.floor(now.getTime() / 60_000), patchMarket, undefined, asked ? 1 : undefined);
  set({ busy: false, waiting: series.next !== null, problems: summary([...quotes, ...series.problems]) });
  if (series.next !== null) later = setTimeout(() => { if (visible()) void refresh(); }, series.next + 500);
  if (again) { again = false; void refresh(); }
}

/** Refreshes on opening, and every minute while the app is visible and New York is trading. */
export function startLive(): () => void {
  const onShow = () => { if (visible()) void refresh(); };
  const timer = setInterval(() => { if (visible() && usMarketOpen(new Date())) void refresh(); }, EVERY);
  document.addEventListener("visibilitychange", onShow);
  addEventListener("online", onShow);
  onShow();
  return () => { clearInterval(timer); clearTimeout(later); document.removeEventListener("visibilitychange", onShow); removeEventListener("online", onShow); };
}
