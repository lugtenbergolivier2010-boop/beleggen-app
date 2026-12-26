import { useState, type CSSProperties } from "react";
import { parseUserData } from "../data/backup";
import { refresh } from "../data/live";
import { set, type State } from "../data/store";
import type { UserData } from "../types";
import { Deck } from "./Deck";
import { Disclaimer } from "./Home";
import { NoteHead } from "./NoteHead";

async function saveBackup(user: UserData, today: string): Promise<string> {
  const file = new File([JSON.stringify(user, null, 1)], `holdings-${today}.backup.json`, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return "Backup handed over."; }
    catch (e) { if ((e as Error).name === "AbortError") return "No backup was saved."; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return "Backup downloaded.";
}

export function Settings({ state, today }: { state: State; today: string }) {
  const [finnhub, setFinnhub] = useState(state.keys.finnhub);
  const [twelve, setTwelve] = useState(state.keys.twelve);
  const [said, setSaid] = useState("");
  const [incoming, setIncoming] = useState<UserData | null>(null);
  const saveKeys = () => {
    set({ keys: { finnhub: finnhub.trim(), twelve: twelve.trim() } });
    setSaid("Keys saved.");
    void refresh();
  };
  const choose = async (f: File | undefined) => {
    if (!f) return;
    setSaid("");
    try { setIncoming(parseUserData(await f.text())); } catch (e) { setIncoming(null); setSaid((e as Error).message); }
  };
  return (
    <div className="soft" style={{ "--note": "#35D0C6" } as CSSProperties}>
      <Deck id="settings" mark="$" names={["Price keys", "Backup"]} head={<>
      <NoteHead color="#35D0C6" glyph="$" height={184} beside>
        <h1>Settings</h1>
        <p>Price keys and your backup</p>
      </NoteHead>
      <p role="status" className={said ? "notice said" : ""}>{said}</p></>}>
      <>
      <section className="panel">
        <h2>Price keys</h2>
        <p className="small">Free accounts at both sites give you a key. Keys stay on this phone and are sent only to the site they belong to. They are not in your backup.</p>
        <form onSubmit={(e) => { e.preventDefault(); saveKeys(); }}>
          <label>Finnhub key <small>US shares, every minute. Get one at finnhub.io</small>
            <input name="finnhub-key" autoComplete="off" autoCapitalize="none" spellCheck={false} value={finnhub} onChange={(e) => setFinnhub(e.target.value)} /></label>
          <label>Twelve Data key <small>US closing prices for the charts, and the world fund. Get one at twelvedata.com</small>
            <input name="twelve-key" autoComplete="off" autoCapitalize="none" spellCheck={false} value={twelve} onChange={(e) => setTwelve(e.target.value)} /></label>
          <button className="primary">Save keys</button>
        </form>
      </section>
      <Disclaimer />
      </>
      <>
      <section className="panel">
        <h2>Backup</h2>
        <p className="small">Your transactions exist only on this phone. Save a backup after each purchase, for example in iCloud Drive.</p>
        <div className="actions">
          <button type="button" className="primary" disabled={state.user.txs.length === 0}
            onClick={async () => setSaid(await saveBackup(state.user, today))}>Save backup</button>
        </div>
        <label style={{ marginTop: 24 }}>Restore a backup
          <input type="file" accept=".json,application/json" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {incoming && <div className="notice">
          <p>This backup has {incoming.txs.length} transactions. It replaces the {state.user.txs.length} on this phone.</p>
          <div className="actions">
            <button type="button" className="danger" onClick={() => { set({ user: incoming }); setIncoming(null); setSaid("Backup restored."); void refresh(); }}>Replace</button>
            <button type="button" onClick={() => setIncoming(null)}>Keep current</button>
          </div></div>}
      </section>
      </>
      </Deck>
    </div>
  );
}
