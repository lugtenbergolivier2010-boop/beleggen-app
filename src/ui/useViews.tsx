import { useMemo, type ReactNode } from "react";
import { closeSeries, fundPrice, minuteSeries, type Series } from "../calc/series";
import { viewsOf, type Views } from "../calc/view";
import type { State } from "../data/store";

/** All ranges of the portfolio, next to the same money left alone or put in the world fund. */
export function useViews({ user, market }: State, today: string, fund = false): { views: Views; close: Series } {
  return useMemo(() => {
    const minute = minuteSeries(user, market, today), close = closeSeries(user, market, today);
    return { views: viewsOf(minute, close, fund ? (p, last) => fundPrice(market, p, last) : undefined), close };
  }, [user, market, today, fund]);
}

/** What to do or to wait for while there is nothing to show at all. */
export function whyEmpty(state: State, us: boolean, what = "The chart"): ReactNode {
  if (us && !state.keys.twelve) return <>{what} needs a free Twelve Data key. <a href="#/settings">Open settings</a></>;
  return us ? `${what} starts with the first prices after your purchase.` : `${what} starts once you have entered prices for two days.`;
}

/** Why hours and days are not there yet, in one line, or nothing when they are. */
export function whyMissing(state: State, views: Views, us: boolean): ReactNode {
  if (views.hour && views.day) return undefined;
  if (!us) return "Hours and days need live prices";
  if (!state.keys.twelve) return <a href="#/settings">Add a free key for hours and days</a>;
  return state.waiting || state.busy ? "More prices load within a minute" : undefined;
}
