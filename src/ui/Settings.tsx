import { useState } from "react";
import { parseUserData } from "../data/backup";
import { refresh } from "../data/live";
import { tryKeys } from "../data/refresh";
import { set, type State } from "../data/store";
import type { Keys, UserData } from "../types";
import { Deck } from "./Deck";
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

type Verdict = Record<keyof Keys, string>;

/** One key with where to get it, and whether it works. */
function KeyField({ name, title, what, site, value, onChange, verdict }: { name: keyof Keys; title: string; what: string; site: [string, string]; value: string; onChange: (v: string) => void; verdict: Verdict | null }) {
  const wrong = verdict?.[name];
  return (
    <div className="keyField">
      <label>{title} <small>{what}</small>
        <input name={`${name}-key`} autoComplete="off" autoCapitalize="none" spellCheck={false} value={value} onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!wrong} aria-describedby={`${name}-verdict`} /></label>
      <p className="small" id={`${name}-verdict`} role="status">{verdict && value.trim()
        ? <span className={wrong ? "down" : "up"}>{wrong || "This key works."}</span>
        : <a href={site[1]} target="_blank" rel="noreferrer">Get a free key at {site[0]}</a>}</p>
    </div>
  );
}

export function Settings({ state, today }: { state: State; today: string }) {
  const [draft, setDraft] = useState<Keys>(state.keys);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [trying, setTrying] = useState(false);
  const [said, setSaid] = useState("");
  const [incoming, setIncoming] = useState<UserData | null>(null);
  const edit = (k: keyof Keys) => (v: string) => { setDraft({ ...draft, [k]: v }); setVerdict(null); };
  const saveKeys = async () => {
    const keys = { finnhub: draft.finnhub.trim(), twelve: draft.twelve.trim() };
    set({ keys });
    setTrying(true);
    setVerdict(await tryKeys(keys, today));
    setTrying(false);
    void refresh();
  };
  const choose = async (f: File | undefined) => {
    if (!f) return;
    setSaid("");
    try { setIncoming(parseUserData(await f.text())); } catch (e) { setIncoming(null); setSaid((e as Error).message); }
  };
  return (
    <div className="soft">
      <Deck id="settings" mark="$" names={["Price keys", "Backup"]} head={<>
      <NoteHead glyph="$" height={124}>
        <h1>Settings</h1>
        <p>Price keys and your backup</p>
      </NoteHead>
      <p role="status" className={said ? "notice said" : ""}>{said}</p></>}>
      <>
      <section className="panel" aria-label="Price keys">
        <p className="small">US prices need one free key. Make an account, copy the key and paste it here. It stays on this phone and goes only to that site.</p>
        <form onSubmit={(e) => { e.preventDefault(); void saveKeys(); }}>
          <KeyField name="twelve" title="Twelve Data key" what="Prices every ten minutes, and all charts" site={["twelvedata.com", "https://twelvedata.com"]} value={draft.twelve} onChange={edit("twelve")} verdict={verdict} />
          <KeyField name="finnhub" title="Finnhub key, if you like" what="Prices every minute" site={["finnhub.io", "https://finnhub.io/register"]} value={draft.finnhub} onChange={edit("finnhub")} verdict={verdict} />
          <button className="primary" disabled={trying}>{trying ? "Trying your keys…" : "Save keys"}</button>
        </form>
      </section>
      </>
      <>
      <section className="panel" aria-label="Backup">
        <p className="small">Your transactions exist only on this phone. Save a backup after each purchase, for example in iCloud Drive. Your keys are not in it.</p>
        <div className="actions">
          <button type="button" className="primary" disabled={state.user.txs.length === 0}
            onClick={async () => setSaid(await saveBackup(state.user, today))}>Save backup</button>
        </div>
        <label>Restore a backup
          <input type="file" accept=".json,application/json" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {incoming && <div className="notice">
          <p>This backup has {incoming.txs.length} {incoming.txs.length === 1 ? "transaction" : "transactions"}. It replaces the {state.user.txs.length} on this phone.</p>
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
