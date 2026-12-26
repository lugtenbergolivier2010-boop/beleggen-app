import { isoDay, usMarketOpen } from "../calc/time";
import { refreshDaily, refreshQuotes } from "./refresh";
import { getState, patchMarket, set } from "./store";

const EVERY = 60_000;
let again = false;

export async function refresh(): Promise<void> {
  if (getState().busy) { again = true; return; }
  if (getState().user.txs.length === 0) return;
  set({ busy: true });
  const { user, market, keys } = getState();
  const problems = [
    ...await refreshQuotes(user, keys, patchMarket),
    ...await refreshDaily(user, market, keys, isoDay(new Date()), patchMarket),
  ];
  set({ busy: false, problems });
  if (again) { again = false; void refresh(); }
}

/** Refreshes on opening, and every minute while the app is visible and New York is trading. */
export function startLive(): () => void {
  const visible = () => document.visibilityState === "visible";
  const onShow = () => { if (visible()) void refresh(); };
  const timer = setInterval(() => { if (visible() && usMarketOpen(new Date())) void refresh(); }, EVERY);
  document.addEventListener("visibilitychange", onShow);
  onShow();
  return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onShow); };
}
