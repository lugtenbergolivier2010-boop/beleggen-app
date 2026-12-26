import { useSyncExternalStore } from "react";
import type { Keys, MarketData, UserData } from "../types";
import { parseUserData } from "./backup";

const noUser = (): UserData => ({ version: 1, instruments: {}, txs: [], manual: {} });
const noMarket = (): MarketData => ({ quotes: {}, history: {}, minutes: {}, fetched: {}, usdPerEur: {} });

export interface State {
  user: UserData; market: MarketData; keys: Keys;
  problems: string[];
  busy: boolean;
  /** More prices follow when the free requests allow it. */
  waiting: boolean;
  saveFailed: boolean;
}

const NAMES = { user: "beleggen.user", market: "beleggen.market", keys: "beleggen.keys" } as const;

function read<T>(name: string, fallback: T, parse: (s: string) => T): T {
  let text: string | null = null;
  try { text = localStorage.getItem(name); } catch { /* storage is switched off, saving will say so */ }
  if (!text) return fallback;
  try { return parse(text); } catch {
    try { localStorage.setItem(`${name}.unreadable`, text); } catch { /* full */ } // never overwrite what cannot be read
    return fallback;
  }
}

let state: State = {
  user: read(NAMES.user, noUser(), parseUserData),
  market: read(NAMES.market, noMarket(), (s) => ({ ...noMarket(), ...JSON.parse(s) as MarketData })),
  keys: read(NAMES.keys, { finnhub: "", twelve: "" }, (s) => JSON.parse(s) as Keys),
  problems: [], busy: false, waiting: false, saveFailed: false,
};

const listeners = new Set<() => void>();
export const getState = () => state;
export const useStore = () => useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, getState);

export function set(next: Partial<State>): void {
  state = { ...state, ...next };
  for (const k of ["user", "market", "keys"] as const) {
    if (!(k in next)) continue;
    try {
      localStorage.setItem(NAMES[k], JSON.stringify(state[k]));
      if (k === "user") state = { ...state, saveFailed: false };
    } catch { if (k !== "market") state = { ...state, saveFailed: true }; }
  }
  listeners.forEach((f) => f());
}

export const patchMarket = (f: (m: MarketData) => MarketData) => set({ market: f(state.market) });
export const patchUser = (f: (u: UserData) => UserData) => set({ user: f(state.user) });
