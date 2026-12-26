import { useEffect, useState } from "react";
import { portfolio } from "../calc/portfolio";
import { isoDay } from "../calc/time";
import { startLive } from "../data/live";
import { useStore } from "../data/store";
import { Compare } from "./Compare";
import { Entry } from "./Entry";
import { HoldingPage } from "./HoldingPage";
import { Home } from "./Home";
import { Settings } from "./Settings";

const here = () => location.hash.replace(/^#\/?/, "");
export const go = (path: string) => { location.hash = `#/${path}`; };

const TABS = [["", "€", "Portfolio"], ["add", "+", "Add"], ["compare", "%", "Compare"], ["settings", "$", "Settings"]] as const;

export function App() {
  const state = useStore();
  const [path, setPath] = useState(here);
  useEffect(() => startLive(), []);
  useEffect(() => {
    const f = () => { setPath(here()); scrollTo(0, 0); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);

  const today = isoDay(new Date());
  const p = portfolio(state.user, state.market, today);
  const [page = "", arg = ""] = path.split("/").map(decodeURIComponent);
  const h = [...p.open, ...p.closed].find((x) => x.instrument.id === arg);

  return (
    <>
      <main>
        {state.saveFailed && <p className="notice bad" role="alert">Your last change could not be saved on this phone. Save a backup in Settings now.</p>}
        {page === "add" ? <Entry key={arg} state={state} instrumentId={arg} today={today} />
          : page === "holding" && h ? <HoldingPage h={h} state={state} today={today} />
          : page === "compare" ? <Compare state={state} today={today} />
          : page === "settings" ? <Settings state={state} today={today} />
          : <Home p={p} state={state} today={today} />}
        <footer>For personal use. Not investment advice. Investing carries risk and you may lose your capital.</footer>
      </main>
      {page !== "add" && <nav aria-label="Main">
        {TABS.map(([to, mark, name]) => {
          const active = to === page || (to === "" && page === "holding");
          return <a key={to} href={`#/${to}`} aria-current={active ? "page" : undefined}><b aria-hidden="true">{mark}</b>{name}</a>;
        })}
      </nav>}
    </>
  );
}
