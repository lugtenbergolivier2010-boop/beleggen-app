import { useEffect, useRef, useState, type CSSProperties } from "react";
import { portfolio } from "../calc/portfolio";
import { isoDay } from "../calc/time";
import { startLive } from "../data/live";
import { useStore } from "../data/store";
import { Compare } from "./Compare";
import { Entry } from "./Entry";
import { HoldingPage } from "./HoldingPage";
import { Home } from "./Home";
import { Settings } from "./Settings";
import { TabBar, tabOf } from "./TabBar";
import { onSay } from "./toast";

const here = () => location.hash.replace(/^#\/?/, "");
export const go = (path: string) => { location.hash = `#/${path}`; };

export function App() {
  const state = useStore();
  const [path, setPath] = useState(here);
  useEffect(() => startLive(), []);
  useEffect(() => {
    const f = () => { setPath(here()); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);

  const [said, setSaid] = useState<{ text: string } | null>(null);
  useEffect(() => onSay((text) => setSaid({ text })), []);
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(null), 2600); return () => clearTimeout(t); }, [said]);

  const today = isoDay(new Date());
  const p = portfolio(state.user, state.market, today);
  const [page = "", arg = ""] = path.split("/").map(decodeURIComponent);
  const h = [...p.open, ...p.closed].find((x) => x.instrument.id === arg);

  // A page comes in from the side its tab is on. A holding opens from its list.
  const tab = tabOf(page), place = tab + (page === "holding" ? 0.5 : 0);
  const was = useRef({ page, place, from: 0 });
  if (was.current.page !== page) was.current = { page, place, from: Math.sign(place - was.current.place) };

  return (
    <>
      <main key={page} style={{ "--from": was.current.from } as CSSProperties}>
        {state.saveFailed && <p className="notice bad" role="alert">Your last change could not be saved on this phone. Save a backup in Settings now.</p>}
        {page === "add" ? <Entry key={arg} state={state} instrumentId={arg} today={today} />
          : page === "holding" && h ? <HoldingPage h={h} state={state} today={today} />
          : page === "compare" ? <Compare state={state} today={today} />
          : page === "settings" ? <Settings state={state} today={today} />
          : <Home p={p} state={state} today={today} />}
      </main>
      <TabBar at={tab} />
      <div role="status">{said && <p className="toast">{said.text}</p>}</div>
    </>
  );
}
